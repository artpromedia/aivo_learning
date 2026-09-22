/**
 * C02 — the model-serving governance allowlist (pure).
 *
 * Every allowed path/method resolves to exactly one operation id and one
 * `model_program.*` capability; everything else is denied before any proxy
 * decision. Step-up flags agree with `@aivo/security` HIGH_RISK_OPERATIONS,
 * and the canonical JSON / digest helpers produce the bytes the gateway
 * hashes on its side.
 */
import { describe, expect, it } from "vitest";
import { capabilityStepUpScope, highRiskOperation } from "@aivo/security/platform";
import {
  CAMPAIGN_TRANSITION_PATTERN,
  EMPTY_BODY_DIGEST,
  MODEL_PROGRAM_MUTATIONS,
  TRANSITION_OPERATIONS,
  canonicalJson,
  matchPattern,
  normalizeModelServingSegments,
  resolveModelServingOperation,
  sha256Digest,
} from "@/lib/platform-api/model-program-operations";

const seg = (p: string) => p.split("/").filter(Boolean);

function mutation(path: string, body?: unknown) {
  const r = resolveModelServingOperation("POST", seg(path), body);
  if (r.kind !== "mutation") throw new Error(`${path} resolved to ${JSON.stringify(r)}`);
  return r.operation;
}

describe("matchPattern", () => {
  it("matches literal, single-segment and multi-segment wildcards exactly", () => {
    expect(matchPattern("internal/model-program/sources", seg("internal/model-program/sources"))).toBe(true);
    expect(matchPattern("internal/model-program/sources", seg("internal/model-program/sources/x"))).toBe(false);
    expect(matchPattern("a/*/b", seg("a/1/b"))).toBe(true);
    expect(matchPattern("a/*/b", seg("a/1/2/b"))).toBe(false);
    expect(matchPattern("a/**/b", seg("a/1/b"))).toBe(true);
    expect(matchPattern("a/**/b", seg("a/1/2/3/b"))).toBe(true);
    expect(matchPattern("a/**/b", seg("a/b"))).toBe(false);
  });

  it("strips the optional api/model-serving prefix and traversal segments", () => {
    expect(normalizeModelServingSegments(["api", "model-serving", "model-program", "campaigns"])).toEqual([
      "model-program",
      "campaigns",
    ]);
    expect(normalizeModelServingSegments(["model-program", "..", ".", "campaigns", ""])).toEqual([
      "model-program",
      "campaigns",
    ]);
  });
});

describe("resolveModelServingOperation — the allowlist", () => {
  it("resolves every static mutation rule to its operation and capability", () => {
    const cases: Array<[string, string, string, boolean]> = [
      ["internal/model-program/sources", "model_program.source.register", "model_program.author", false],
      ["internal/model-program/sources/s1/grants", "model_program.source.grant", "model_program.author", false],
      ["internal/model-program/sources/s1/revoke", "model_program.source.revoke", "model_program.revoke", true],
      ["internal/model-program/manifests", "model_program.manifest.create", "model_program.author", false],
      ["internal/model-program/manifests/m1/build", "model_program.manifest.build", "model_program.author", false],
      ["internal/model-program/manifests/m1/reports", "model_program.manifest.report", "model_program.author", false],
      ["internal/model-program/manifests/m1/decision", "model_program.manifest.decide", "model_program.approve", true],
      ["internal/model-program/base-models", "model_program.base_model.register", "model_program.author", false],
      ["internal/model-program/base-models/b1/evaluation", "model_program.base_model.evaluate", "model_program.author", false],
      ["internal/model-program/base-models/b1/decision", "model_program.base_model.decide", "model_program.approve", true],
      ["internal/model-program/campaigns", "model_program.campaign.create", "model_program.author", false],
      ["internal/model-program/source-cards/import", "model_program.source_card.import", "model_program.author", false],
      ["internal/model-program/source-cards/refresh", "model_program.source_card.refresh", "model_program.operate", false],
      ["internal/model-program/source-cards/c1/decide", "model_program.source_card.decide", "model_program.approve", true],
      ["internal/model-program/source-cards/c1/revoke", "model_program.source_card.revoke", "model_program.revoke", true],
      ["internal/model-program/dataset-releases", "model_program.dataset_release.seed", "model_program.author", false],
      ["internal/model-program/dataset-releases/tombstone-source", "model_program.dataset_release.tombstone_source", "model_program.revoke", true],
      ["internal/model-program/dataset-releases/deletions", "model_program.dataset_release.deletions", "model_program.revoke", true],
      ["internal/model-program/dataset-releases/fam/ds/0.2.2/approvals", "model_program.dataset_release.approve", "model_program.approve", true],
      ["internal/model-program/dataset-releases/fam/ds/0.2.2/activate", "model_program.dataset_release.activate", "model_program.operate", false],
      ["internal/model-program/dataset-releases/fam/ds/0.2.2/rollback", "model_program.dataset_release.rollback", "model_program.operate", false],
      ["internal/model-program/dataset-releases/fam/ds/0.2.2/consumers", "model_program.dataset_release.consumer", "model_program.author", false],
    ];
    for (const [path, operationId, capability, stepUp] of cases) {
      expect(mutation(path), path).toEqual({ operationId, capability, stepUp });
      // The api/model-serving prefix resolves identically.
      expect(mutation(`api/model-serving/${path}`), path).toEqual({ operationId, capability, stepUp });
    }
    expect(cases.length).toBe(MODEL_PROGRAM_MUTATIONS.length);
  });

  it("decides campaign transitions from body.toStatus and refuses everything else", () => {
    const path = "internal/model-program/campaigns/c1/transition";
    expect(matchPattern(CAMPAIGN_TRANSITION_PATTERN, seg(path))).toBe(true);
    expect(mutation(path, { toStatus: "approved" })).toEqual({
      operationId: "model_program.campaign.transition.approved",
      capability: "model_program.approve",
      stepUp: true,
    });
    for (const to of ["qualified", "rejected"]) {
      expect(mutation(path, { toStatus: to }).capability).toBe("model_program.qualify");
      expect(mutation(path, { toStatus: to }).stepUp).toBe(true);
    }
    for (const to of ["queued", "cancelled", "staging", "canary"]) {
      expect(mutation(path, { toStatus: to })).toEqual({
        operationId: `model_program.campaign.transition.${to}`,
        capability: "model_program.operate",
        stepUp: false,
      });
    }
    // Promotions the release process owns, runner edges, junk: never from the console.
    for (const to of ["production", "registered", "shadow", "evaluating", "running", "completed", "failed", "draft", 42, null]) {
      const r = resolveModelServingOperation("POST", seg(path), { toStatus: to });
      expect(r.kind, String(to)).toBe("denied");
    }
    expect(resolveModelServingOperation("POST", seg(path), undefined).kind).toBe("denied");
    expect(resolveModelServingOperation("POST", seg(path), "not-an-object").kind).toBe("denied");
    expect(Object.keys(TRANSITION_OPERATIONS).sort()).toEqual(
      ["approved", "cancelled", "canary", "qualified", "queued", "rejected", "staging"].sort(),
    );
  });

  it("never proxies promotion, rollback, kill-switch, the runner protocol, invoke or non-POST verbs", () => {
    const denied: Array<[string, string]> = [
      ["POST", "internal/deployments"],
      ["POST", "internal/deployments/dep_1/rollback"],
      ["POST", "internal/kill-switch"],
      ["POST", "internal/model-program/campaigns/claim"],
      ["POST", "internal/model-program/campaigns/c1/heartbeat"],
      ["POST", "internal/model-program/campaigns/c1/suspend"],
      ["POST", "internal/model-program/campaigns/c1/complete"],
      ["POST", "internal/model-program/campaigns/c1/fail"],
      ["POST", "v1/aivo-embed/invoke"],
      ["POST", "v1/aivo-embed/shadow-invoke"],
      ["POST", "model-program/campaigns"],
      ["POST", "internal/model-program/sources/s1"],
      ["POST", "internal/model-program/sources/s1/grants/extra"],
      ["POST", "internal/model-program/unknown"],
      ["PUT", "internal/model-program/sources"],
      ["PATCH", "internal/model-program/manifests/m1/decision"],
      ["DELETE", "internal/model-program/sources/s1"],
      ["GET", "internal/kill-switch"],
      ["GET", "internal/deployments"],
      ["GET", "internal/model-program/sources"],
      ["GET", "health"],
      ["GET", ""],
    ];
    for (const [method, path] of denied) {
      const r = resolveModelServingOperation(method, seg(path), { toStatus: "approved" });
      expect(r, `${method} ${path}`).toEqual({ kind: "denied", reason: "OPERATION_NOT_ALLOWED" });
    }
  });

  it("allows the console's read paths under model_program.read", () => {
    for (const path of [
      "model-program/campaigns",
      "model-program/source-cards",
      "model-program/dataset-releases/fam/ds/0.2.2",
      "deployments",
      "readiness",
      "api/model-serving/readiness",
      "capability-registry",
    ]) {
      const r = resolveModelServingOperation("GET", seg(path), undefined);
      expect(r.kind, path).toBe("read");
      if (r.kind === "read") expect(r.capability).toBe("model_program.read");
    }
  });

  it("agrees with @aivo/security on which operations are step-up gated", () => {
    for (const rule of MODEL_PROGRAM_MUTATIONS) {
      expect(rule.stepUp, rule.operationId).toBe(capabilityStepUpScope(rule.capability) !== null);
      expect(Boolean(highRiskOperation(rule.capability)), rule.operationId).toBe(rule.stepUp);
      if (rule.stepUp) expect(highRiskOperation(rule.capability)?.scope).toBe("config:update");
    }
    for (const [state, rule] of Object.entries(TRANSITION_OPERATIONS)) {
      expect(rule.stepUp, state).toBe(capabilityStepUpScope(rule.capability) !== null);
    }
  });
});

describe("canonical body digest", () => {
  it("sorts keys recursively, drops undefined and uses compact separators", () => {
    expect(canonicalJson({ b: 1, a: { z: [3, { y: 2, x: 1 }], c: "é" }, u: undefined })).toBe(
      '{"a":{"c":"é","z":[3,{"x":1,"y":2}]},"b":1}',
    );
    expect(canonicalJson([{ b: 1, a: 2 }])).toBe('[{"a":2,"b":1}]');
    expect(canonicalJson("s")).toBe('"s"');
  });

  it("digests bytes as sha256:<hex>, with the RFC-known empty digest", () => {
    expect(EMPTY_BODY_DIGEST).toBe(
      "sha256:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    );
    expect(sha256Digest("abc")).toBe(
      "sha256:ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
    expect(sha256Digest(new TextEncoder().encode("abc"))).toBe(sha256Digest("abc"));
  });
});
