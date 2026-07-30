/**
 * Consent forwarding — web BFF → data-governance-svc canonical ledger
 * (ADR 0014 D7).
 *
 * Pins:
 *  - recordConsent forwards {subjectId, consentTypes:[child_data_collection,
 *    ai_personalization], granted:true, source:'web_bff'} with x-service-token;
 *  - revokeConsent forwards granted:false;
 *  - an unreachable governance-svc NEVER voids the local consent, is retried,
 *    and an exhausted delivery lands in the DEAD-LETTER queue (durable,
 *    replayable failure record) — not a silent drop, not a fake success;
 *  - an unconfigured topology (no DATA_GOVERNANCE_SVC_URL) is a deliberate
 *    no-op (the local table is the ledger of record) with no dead letters.
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T } from "../core/rbac";
import { recordConsent, revokeConsent, hasActiveConsent } from "../services/compliance/consent";
import {
  registerConsentGovernanceForwarder,
  _resetConsentForwarderRegistration,
} from "../services/compliance/consentForwarding";
import { _resetSubscribers } from "../events/bus";

const parent = { id: "sarah", role: "parent" as const, tenantId: T };
const GOV = "http://governance.test";

let db: Db;
beforeAll(async () => {
  db = await createTestDb();
  await seed(db);
});

beforeEach(() => {
  _resetSubscribers();
  _resetConsentForwarderRegistration();
  registerConsentGovernanceForwarder();
  vi.stubEnv("DATA_GOVERNANCE_SVC_URL", GOV);
  vi.stubEnv("INTERNAL_SERVICE_TOKEN", "internal-test-token");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function captureFetch(status = 200) {
  const calls: Array<{ url: string; headers: Record<string, string>; body: Record<string, unknown> }> = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: unknown, init?: RequestInit) => {
      calls.push({
        url: String(url),
        headers: (init?.headers as Record<string, string>) ?? {},
        body: JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>,
      });
      return { ok: status < 400, status, json: async () => ({ ok: true }) } as unknown as Response;
    }),
  );
  return calls;
}

describe("consent → data-governance mirror", () => {
  it("recordConsent forwards the grant with the exact internal contract", async () => {
    const calls = captureFetch();
    await recordConsent(db, parent, { learnerId: "fw-kid-1", guardianId: "sarah", method: "signed_form" });

    const forward = calls.find((c) => c.url === `${GOV}/api/data-governance/internal/consents`);
    expect(forward).toBeDefined();
    expect(forward!.headers["x-service-token"]).toBe("internal-test-token");
    expect(forward!.body).toMatchObject({
      subjectId: "fw-kid-1",
      consentTypes: ["child_data_collection", "ai_personalization"],
      granted: true,
      source: "web_bff",
    });
  });

  it("revokeConsent forwards granted:false", async () => {
    captureFetch();
    await recordConsent(db, parent, { learnerId: "fw-kid-2", guardianId: "sarah", method: "gov_id" });
    const calls = captureFetch();
    await revokeConsent(db, parent, "fw-kid-2");
    const forward = calls.find((c) => c.url.includes("/internal/consents"));
    expect(forward!.body).toMatchObject({ subjectId: "fw-kid-2", granted: false });
  });

  it("an unreachable governance-svc never voids the local consent and DEAD-LETTERS the delivery", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("ECONNREFUSED"))));
    const consoleErr = vi.spyOn(console, "error").mockImplementation(() => {});

    await recordConsent(db, parent, { learnerId: "fw-kid-3", guardianId: "sarah", method: "signed_form" });

    // Local consent stands.
    expect(await hasActiveConsent(db, T, "fw-kid-3")).toBe(true);
    // Retried (3 attempts) then parked as a durable, replayable dead letter.
    expect((fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.length).toBe(3);
    const dead = await db
      .select()
      .from(s.eventDeadLetters)
      .where(eq(s.eventDeadLetters.consumerId, "governance-consent-forwarder"));
    expect(dead).toHaveLength(1);
    expect(dead[0].eventType).toBe("compliance.consent.recorded");
    expect(dead[0].error).toMatch(/unreachable/i);
    expect(consoleErr).toHaveBeenCalled();
  });

  it("unconfigured topology: no forward, no dead letter — the local table is the ledger", async () => {
    vi.stubEnv("DATA_GOVERNANCE_SVC_URL", "");
    const calls = captureFetch();
    await recordConsent(db, parent, { learnerId: "fw-kid-4", guardianId: "sarah", method: "signed_form" });
    expect(calls.filter((c) => c.url.includes("/internal/consents"))).toHaveLength(0);
    const dead = await db
      .select()
      .from(s.eventDeadLetters)
      .where(eq(s.eventDeadLetters.eventType, "compliance.consent.recorded"));
    expect(dead).toHaveLength(1); // only the one from the unreachable test above
  });
});
