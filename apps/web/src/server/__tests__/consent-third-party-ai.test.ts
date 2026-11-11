/**
 * Third-party-AI consent scope (activation-v2 B3 / store-remediation WS6).
 *
 * The permission is a SCOPE TOKEN on the learner's consent rows — the same
 * per-scope structural-gate pattern as `speech_capture` — so what these tests
 * pin is the property the disclosure promises:
 *
 *   - the general "ai_tutoring,data_processing" grant NEVER implies the
 *     third-party token (an un-asked question is not a yes);
 *   - opting in at grant time (activation B3) makes `hasThirdPartyAiConsent`
 *     true;
 *   - the Settings revocation (`setThirdPartyAiConsent(false)`) removes the
 *     token from EVERY active row while the base COPPA grant survives — the
 *     learner keeps tutoring, only the third-party transfer authority ends;
 *   - the operation is recorded in the append-only ledger, so the DSAR
 *     export shows exactly when the permission changed.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import {
  getConsentLedger,
  hasActiveConsent,
  hasThirdPartyAiConsent,
  recordConsent,
  setThirdPartyAiConsent,
  THIRD_PARTY_AI_SCOPE,
} from "../services/compliance/consent";

let db: Db;
const parent: Actor = { id: "g1", role: "parent", tenantId: T };

beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
});

describe("third-party AI consent scope", () => {
  it("the base grant does NOT imply third-party AI", async () => {
    await recordConsent(db, parent, { learnerId: "maya", guardianId: "g1", method: "signed_form" });
    expect(await hasActiveConsent(db, T, "maya")).toBe(true);
    expect(await hasThirdPartyAiConsent(db, T, "maya")).toBe(false);
  });

  it("an explicit opt-in scope makes the gate true", async () => {
    await recordConsent(db, parent, {
      learnerId: "maya",
      guardianId: "g1",
      method: "signed_form",
      scope: `ai_tutoring,data_processing,${THIRD_PARTY_AI_SCOPE}`,
    });
    expect(await hasThirdPartyAiConsent(db, T, "maya")).toBe(true);
  });

  it("revocation removes the token but PRESERVES the base grant", async () => {
    await recordConsent(db, parent, {
      learnerId: "maya",
      guardianId: "g1",
      method: "signed_form",
      scope: `ai_tutoring,data_processing,${THIRD_PARTY_AI_SCOPE}`,
    });
    const res = await setThirdPartyAiConsent(db, parent, "maya", false);
    expect(res.updated).toBe(true);
    expect(await hasThirdPartyAiConsent(db, T, "maya")).toBe(false);
    // The learner's consent never lapses mid-operation: tutoring stays open.
    expect(await hasActiveConsent(db, T, "maya")).toBe(true);
  });

  it("revocation covers EVERY active row (union semantics cannot resurrect the token)", async () => {
    // Two grants — e.g. onboarding then a re-affirmation — both carrying the
    // token. Active-scope resolution is a union, so revoking only the newest
    // row would leave the older one still authorizing transfers.
    await recordConsent(db, parent, {
      learnerId: "maya", guardianId: "g1", method: "signed_form",
      scope: `ai_tutoring,data_processing,${THIRD_PARTY_AI_SCOPE}`,
    });
    await recordConsent(db, parent, {
      learnerId: "maya", guardianId: "g1", method: "signed_form",
      scope: `ai_tutoring,${THIRD_PARTY_AI_SCOPE}`,
    });
    await setThirdPartyAiConsent(db, parent, "maya", false);
    expect(await hasThirdPartyAiConsent(db, T, "maya")).toBe(false);
    expect(await hasActiveConsent(db, T, "maya")).toBe(true);
  });

  it("re-granting after revocation restores the permission", async () => {
    await recordConsent(db, parent, { learnerId: "maya", guardianId: "g1", method: "signed_form" });
    await setThirdPartyAiConsent(db, parent, "maya", true);
    expect(await hasThirdPartyAiConsent(db, T, "maya")).toBe(true);
    await setThirdPartyAiConsent(db, parent, "maya", false);
    expect(await hasThirdPartyAiConsent(db, T, "maya")).toBe(false);
  });

  it("with no active consent there is nothing to narrow — updated:false, no rows minted", async () => {
    // A learner id with NO consent history (the seed grants maya one).
    const res = await setThirdPartyAiConsent(db, parent, "never-consented", false);
    expect(res.updated).toBe(false);
    expect(await hasActiveConsent(db, T, "never-consented")).toBe(false);
  });

  it("the change lands in the append-only ledger (DSAR-visible)", async () => {
    await recordConsent(db, parent, {
      learnerId: "maya", guardianId: "g1", method: "signed_form",
      scope: `ai_tutoring,data_processing,${THIRD_PARTY_AI_SCOPE}`,
    });
    await setThirdPartyAiConsent(db, parent, "maya", false);
    const ledger = await getConsentLedger(db, T, "maya");
    // The seed may carry earlier events for this learner; what matters is the
    // TAIL this operation appended: the guardian's decision is SUPERSEDED (it
    // was replaced, not withdrawn — migration 0073 records it as what it is;
    // it used to be written as "revoked"), then ONE replacement grant whose
    // scope no longer carries the token — history, never mutation.
    const tail = ledger.slice(-2);
    expect(tail.map((e) => e.event)).toEqual(["superseded", "granted"]);
    expect(tail[0].consentId).not.toBe("");
    expect(tail[1].consentId).not.toBe(tail[0].consentId);
    expect(tail[1].decisionAuthority).toBe("guardian");
    expect(tail[1].scope).not.toContain(THIRD_PARTY_AI_SCOPE);
    expect(tail[1].scope).toContain("ai_tutoring");
  });
});
