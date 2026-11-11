import { describe, expect, it } from "vitest";
import { evaluateSignerFacts, signerPolicyAllowsActivation, type SignatureFact } from "./signer-policy.js";

const HASH = "hash-current";
const sig = (over: Partial<SignatureFact>): SignatureFact => ({ id: crypto.randomUUID(), signerPersonId: "cm", signerRole: "case_manager", validity: "valid", versionHash: HASH, ...over });
const required = [
  { personId: "cm", role: "case_manager" },
  { personId: "lea", role: "lea_representative" },
];

describe("signer policy", () => {
  it("is complete only when every required signer has a valid signature on the exact content in the role they hold", () => {
    const partial = evaluateSignerFacts("v", HASH, required, [sig({})]);
    expect(partial.complete).toBe(false);
    expect(partial.required.map((r) => r.signed)).toEqual([true, false]);
    const full = evaluateSignerFacts("v", HASH, required, [sig({}), sig({ signerPersonId: "lea", signerRole: "lea_representative" })]);
    expect(full.complete).toBe(true);
    expect(signerPolicyAllowsActivation(full)).toEqual({ ok: true });
  });

  it("does not count a voided signature, a signature on earlier content, or one captured under a role the person does not hold", () => {
    const facts = evaluateSignerFacts("v", HASH, required, [
      sig({ validity: "voided" }),
      sig({ signerPersonId: "lea", signerRole: "lea_representative", versionHash: "hash-before-edit" }),
      sig({ signerPersonId: "lea", signerRole: "case_manager" }),
    ]);
    expect(facts.required).toEqual([
      { personId: "cm", role: "case_manager", signed: false, signatureId: null, resignRequired: false },
      { personId: "lea", role: "lea_representative", signed: false, signatureId: null, resignRequired: true },
    ]);
    expect(facts.currentValidCount).toBe(1);
    expect(facts.staleValidCount).toBe(1);
    expect(signerPolicyAllowsActivation(facts).ok).toBe(false);
  });

  it("never allows activation of unsigned content, even when the roster names no required signer", () => {
    const none = evaluateSignerFacts("v", HASH, [], []);
    expect(none.complete).toBe(true);
    expect(signerPolicyAllowsActivation(none)).toMatchObject({ ok: false });
    const staleOnly = evaluateSignerFacts("v", HASH, [], [sig({ versionHash: "hash-before-edit" })]);
    expect(signerPolicyAllowsActivation(staleOnly).finding).toMatch(/earlier content/);
    expect(signerPolicyAllowsActivation(evaluateSignerFacts("v", HASH, [], [sig({})]))).toEqual({ ok: true });
  });
});
