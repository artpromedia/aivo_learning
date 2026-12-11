import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { policySummary, type PolicyBinding } from "../src/lib/intel-policy.js";

function binding(overrides: Record<string,unknown> = {}): PolicyBinding {
  const owner = (surface:"planner"|"ranker") => {
    const { privateKey, publicKey } = generateKeyPairSync("ed25519");
    const payload = JSON.stringify({
      surface,environment:"test",deployment:"run-1",revision:"rev1",decision:"clear",
      mode:surface === "planner" ? "serving" : "shadow", verifiedAt:"2026-01-01T00:00:00Z",
      ...(surface === "ranker" ? overrides : {}),
    });
    const signature = sign(null,Buffer.from(payload),privateKey).toString("base64url");
    return {surface,publicKey,revision:"rev1",read:async () => ({payload,signature})};
  };
  return {deployment:"run-1",environment:"test",planner:owner("planner"),ranker:owner("ranker")};
}

test("unregistered owners supply no deployment status", async () => {
  const response = await policySummary();
  assert.equal(response.planner.state,"not_configured");
  assert.equal(response.ranker.data,null);
});
test("a signed pair distinguishes serving from shadow", async () => {
  const response = await policySummary(binding());
  assert.equal(response.planner.data?.mode,"serving");
  assert.equal(response.ranker.data?.mode,"shadow");
});
test("invalid attestation on either surface suppresses both projections", async () => {
  const unsigned = binding();
  unsigned.planner.read = async () => ({payload:"{}",signature:""});
  for (const source of [unsigned,binding({revision:"rev2"}),binding({surface:"planner"}),binding({environment:"prod"}),
    binding({deployment:"run-2"}),binding({learnerId:"hidden"}),binding({verifiedAt:"2999-01-01T00:00:00Z"})]) {
    const response = await policySummary(source);
    assert.equal(response.planner.data,null);
    assert.equal(response.ranker.data,null);
    assert.equal(response.ranker.state,"unavailable");
    assert.doesNotMatch(JSON.stringify(response), /hidden|rev1|rev2/);
  }
});
