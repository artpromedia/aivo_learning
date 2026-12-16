import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { sendCommsInternal } from "../src/routes/support.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

describe("Section C — Support findings 2–6", () => {
  it("Finding 2 & 6: sendCommsInternal distinguishes unknown (network/timeout) from failed (HTTP error or no mail provider) and forwards idempotency-key", async () => {
    const prevUrl = process.env.COMMS_SVC_URL;
    try {
      delete process.env.COMMS_SVC_URL;
      assert.deepEqual(await sendCommsInternal("/api/comms/internal/support-case-reply", {}), {
        status: "failed",
        outboxId: null,
      });

      process.env.COMMS_SVC_URL = "http://comms.internal";

      // Timeout / network abort -> "unknown" (distinct from "failed")
      const timeoutRes = await sendCommsInternal(
        "/api/comms/internal/support-case-reply",
        { idempotencyKey: "support-reply:11111111-1111-4111-8111-111111111111" },
        async () => {
          throw new Error("socket hang up");
        },
      );
      assert.deepEqual(timeoutRes, { status: "unknown", outboxId: null });

      // Explicit HTTP 500 -> "failed"
      const httpErrRes = await sendCommsInternal(
        "/api/comms/internal/support-case-reply",
        {},
        async () => new Response("err", { status: 500 }),
      );
      assert.deepEqual(httpErrRes, { status: "failed", outboxId: null });

      // 200 with no mail provider -> "failed" (never "queued")
      const noProviderRes = await sendCommsInternal(
        "/api/comms/internal/support-case-reply",
        {},
        async () =>
          new Response(JSON.stringify({ queued: false, provider: "none" }), {
            status: 200,
            headers: { "content-type": "application/json" },
          }),
      );
      assert.deepEqual(noProviderRes, { status: "failed", outboxId: null });

      // 200 with valid provider + outboxId -> "queued" and forwards idempotency-key header
      let seenKey: string | null = null;
      const okRes = await sendCommsInternal(
        "/api/comms/internal/support-case-reply",
        { idempotencyKey: "support-reply:22222222-2222-4222-8222-222222222222" },
        async (_url, init) => {
          const headers = init?.headers as Record<string, string>;
          seenKey = headers?.["idempotency-key"] ?? null;
          return new Response(
            JSON.stringify({ outboxId: "33333333-3333-4333-8333-333333333333", status: "queued" }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        },
      );
      assert.equal(seenKey, "support-reply:22222222-2222-4222-8222-222222222222");
      assert.deepEqual(okRes, {
        status: "queued",
        outboxId: "33333333-3333-4333-8333-333333333333",
      });
    } finally {
      if (prevUrl === undefined) delete process.env.COMMS_SVC_URL;
      else process.env.COMMS_SVC_URL = prevUrl;
    }
  });

  it("Findings 2, 3, 4, 5: support.ts persists reply before send, masks tenant lookup, enforces 409 hand-off state precondition, and passes ticket.tenantId to canAccessTicket", () => {
    const src = readFileSync(path.resolve(__dirname, "../src/routes/support.ts"), "utf8");

    const insertIdx = src.indexOf("const [pendingRow] = await db");
    const sendIdx = src.indexOf('sendCommsInternal("/api/comms/internal/support-case-reply"');
    assert.ok(insertIdx > 0, "pendingRow insert must exist");
    assert.ok(sendIdx > insertIdx, "reply row must be persisted before sendCommsInternal");
    assert.ok(src.includes("idempotencyKey = `support-reply:${pendingRow.id}`"));

    assert.ok(src.includes("name: unmasked ? r.name : maskName(r.name),\n          masked: !unmasked,"));
    assert.ok(src.includes('code: "handoff_state_conflict"'));
    assert.ok(src.includes("eq(supportCaseHandoffs.status, existing.status)"));
    assert.ok(!src.includes("canAccessTicket(actor, ticket)"));
    assert.ok(src.includes("canAccessTicket(actor, ticket.tenantId ?? null)"));

    // S7: public help-center intake ignores caller-supplied tenantId and carries free-text ref in body
    assert.ok(src.includes("const isPublicHelpCenter = rawChannel === \"help_center\" || callerService === \"help-center\""));
    assert.ok(src.includes("[Visitor-supplied account/organization reference:"));

    // S8 + O4 + L4: learner-context returns no learners when !ticket.userId and constrains tenantId when set
    assert.ok(!src.includes("else if (ticket.tenantId) learnerConds.push(eq(learners.tenantId, ticket.tenantId))"));
    assert.ok(src.includes("if (ticket.tenantId) learnerConds.push(eq(learners.tenantId, ticket.tenantId))"));

    // L2: MFA reset clears mfaMethod, webauthnCredentials, and mfaRecoveryCodes
    assert.ok(src.includes("mfaMethod: null, totpSecretEncrypted: null"));
    assert.ok(src.includes("tx.delete(webauthnCredentials)"));
    assert.ok(src.includes("tx.delete(mfaRecoveryCodes)"));

    // L3: resolveCaseActionTarget uses exact lower(email) + tenant scope, never unescaped ilike
    assert.ok(!src.includes("ilike(users.email, lookupEmail)"));
    assert.ok(src.includes('code: "case_tenant_required"'));

    // F3: support-view request uses registered step-up scope user:impersonate
    assert.ok(!src.includes('"impersonation:start"'));
    assert.ok(src.includes('"user:impersonate"'));
  });
});
