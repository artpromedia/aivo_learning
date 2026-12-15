/**
 * D18 CS-2 contract test: help-center → admin-svc support intake bridge.
 *
 * Pinned as expected-to-fail (`it.fails`, NEVER skipped) until Devin's
 * internal support-intake route (Gate B proposal 1 / CS-2) lands and
 * `apps/help-center/src/lib/support.ts:createTicket` is wired to it.
 *
 * Three contract mismatches verified on the current bridge:
 *   1. Credential: `support.ts:219` sends `Authorization: Bearer ${INTERNAL_SERVICE_TOKEN}`
 *      (a shared secret) to `/api/admin-svc/support/tickets`, which expects a signed
 *      operator JWT with `support.manage` (`admin-svc/src/lib/auth.ts:44-60`). Internal
 *      service intake must authenticate with `x-internal-key` (matching `sendConfirmationEmail`
 *      at `support.ts:256`) against an internal intake route, not forge a Bearer JWT.
 *   2. Structured body: `support.ts:221-224` sends only `{ subject, body }` and drops
 *      structured requester fields (`requesterEmail`, `requestId`, `topic`, `role`).
 *   3. Response parsing: `admin-svc/src/routes/support.ts:433` returns HTTP 201 with
 *      `{ ticket: { id, ... } }`, whereas `support.ts:231-232` reads top-level `json.id`,
 *      so `ticketId` is always `undefined` and `status` stays `"received"`.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSupportRequest, type SupportRequestRecord } from "../support";
import { readRecords } from "../store";

const VALID_INPUT = {
  name: "Jordan Lee",
  email: "jordan.lee@example.test",
  role: "parent" as const,
  topic: "getting-started" as const,
  subject: "Cannot add second learner",
  description: "I clicked Add Learner from the parent dashboard and received an error.",
  consent: true as const,
};

let tempDir: string;
const origEnv = {
  HELP_DATA_DIR: process.env.HELP_DATA_DIR,
  DATABASE_URL: process.env.DATABASE_URL,
  SUPPORT_SVC_URL: process.env.SUPPORT_SVC_URL,
  INTERNAL_SERVICE_TOKEN: process.env.INTERNAL_SERVICE_TOKEN,
  COMMS_SVC_URL: process.env.COMMS_SVC_URL,
};

beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), "aivo-cs2-contract-"));
  process.env.HELP_DATA_DIR = tempDir;
  delete process.env.DATABASE_URL;
  delete process.env.COMMS_SVC_URL;
  process.env.SUPPORT_SVC_URL = "http://admin-svc.internal:3000";
  process.env.INTERNAL_SERVICE_TOKEN = "shared-internal-secret-for-contract-test";
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  rmSync(tempDir, { recursive: true, force: true });
  for (const [k, v] of Object.entries(origEnv)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

describe("D18 CS-2 — help-center to admin-svc support intake contract", () => {
  it(
    "authenticates as an internal service, sends structured requester fields, and stores ticket.id from { ticket: { id } }",
    async () => {
      const captured: { url: string; headers: Headers; body: Record<string, unknown> }[] = [];

      const fetchStub = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
        const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
        const headers = new Headers(init?.headers);
        const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
        captured.push({ url, headers, body });

        // Simulate admin-svc's Proposal 1 intake contract:
        //   - Reject a shared secret passed as a user Bearer JWT (401 invalid_token).
        //   - Require internal service authentication (`x-service-token` or `x-internal-key`).
        //   - Return `{ ticket: { id, caseNumber, subject, status } }` (HTTP 201).
        if (headers.get("authorization") === `Bearer ${process.env.INTERNAL_SERVICE_TOKEN}`) {
          return new Response(JSON.stringify({ code: "invalid_token", error: "Unauthorized" }), {
            status: 401,
            headers: { "content-type": "application/json" },
          });
        }
        const internalCred = headers.get("x-service-token") ?? headers.get("x-internal-key");
        if (internalCred !== process.env.INTERNAL_SERVICE_TOKEN) {
          return new Response(JSON.stringify({ code: "internal_auth_required" }), {
            status: 401,
            headers: { "content-type": "application/json" },
          });
        }
        return new Response(
          JSON.stringify({
            ticket: {
              id: "tkt_cs2_0001",
              caseNumber: "SUP-000001",
              subject: body.subject,
              status: "open",
            },
          }),
          { status: 201, headers: { "content-type": "application/json" } },
        );
      });

      vi.stubGlobal("fetch", fetchStub);
      vi.spyOn(console, "warn").mockImplementation(() => {});
      vi.spyOn(console, "info").mockImplementation(() => {});

      const result = await createSupportRequest(VALID_INPUT, {
        uuid: "11111111-2222-4333-8444-555555555555",
        now: "2026-12-14T20:00:00.000Z",
      });

      expect(fetchStub).toHaveBeenCalledTimes(1);
      const call = captured[0]!;

      // 1. Credential: internal token header, never raw shared secret as Bearer JWT.
      const sentToken = call.headers.get("x-service-token") ?? call.headers.get("x-internal-key");
      expect(sentToken).toBe(process.env.INTERNAL_SERVICE_TOKEN);
      expect(call.headers.get("authorization")).toBeNull();

      // 2. Body: structured requester metadata + source_request_id carried alongside subject/description.
      const expectedRequestId = result.ok ? result.requestId : "";
      expect(call.body.requesterEmail ?? call.body.requester_email).toBe(VALID_INPUT.email);
      expect(call.body.source_request_id ?? call.body.sourceRequestId ?? call.body.requestId).toBe(expectedRequestId);
      expect(call.body.topic).toBe(VALID_INPUT.topic);
      expect(call.body.requesterRole ?? call.body.requester_role ?? call.body.role).toBe(VALID_INPUT.role);

      // 3. Response shape `{ ticket: { id } }` is parsed and persisted as `ticket_created`.
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.status).toBe("ticket_created");
      }
      const stored = await readRecords<SupportRequestRecord>("support_requests");
      expect(stored).toHaveLength(1);
      expect(stored[0]?.ticketId).toBe("tkt_cs2_0001");
      expect(stored[0]?.status).toBe("ticket_created");
    },
  );

  it.fails(
    "duplicate source_request_id returns the same ticket idempotently without creating a second ticket",
    async () => {
      const ticketsBySourceRequestId = new Map<string, { id: string; caseNumber: string }>();
      let createdCount = 0;

      const fetchStub = vi.fn(async (_input: string | URL | Request, init?: RequestInit) => {
        const headers = new Headers(init?.headers);
        const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
        const internalCred = headers.get("x-service-token") ?? headers.get("x-internal-key");
        if (internalCred !== process.env.INTERNAL_SERVICE_TOKEN) {
          return new Response(JSON.stringify({ code: "internal_auth_required" }), {
            status: 401,
            headers: { "content-type": "application/json" },
          });
        }
        const sourceRequestId = String(
          body.source_request_id ?? body.sourceRequestId ?? body.requestId ?? "",
        ).trim();
        if (!sourceRequestId) {
          return new Response(JSON.stringify({ code: "source_request_id_required" }), {
            status: 400,
            headers: { "content-type": "application/json" },
          });
        }
        const existing = ticketsBySourceRequestId.get(sourceRequestId);
        if (existing) {
          return new Response(JSON.stringify({ ticket: { ...existing, status: "open" }, duplicate: true }), {
            status: 200,
            headers: { "content-type": "application/json" },
          });
        }
        createdCount += 1;
        const created = { id: `tkt_cs2_dup_${createdCount}`, caseNumber: `SUP-00000${createdCount}` };
        ticketsBySourceRequestId.set(sourceRequestId, created);
        return new Response(JSON.stringify({ ticket: { ...created, status: "open" } }), {
          status: 201,
          headers: { "content-type": "application/json" },
        });
      });

      vi.stubGlobal("fetch", fetchStub);
      vi.spyOn(console, "warn").mockImplementation(() => {});
      vi.spyOn(console, "info").mockImplementation(() => {});

      const sharedRequestId = "SUP-20261214-DUP001";
      const first = await createSupportRequest(VALID_INPUT, {
        uuid: "11111111-2222-4333-8444-555555555555",
        requestId: sharedRequestId,
        now: "2026-12-14T20:00:00.000Z",
      });
      // Simulate a retry with the same source_request_id from a fresh local store (e.g. second pod or retry after crash).
      const secondDir = mkdtempSync(join(tmpdir(), "aivo-cs2-dup-"));
      try {
        process.env.HELP_DATA_DIR = secondDir;
        const second = await createSupportRequest(VALID_INPUT, {
          uuid: "11111111-2222-4333-8444-555555555555",
          requestId: sharedRequestId,
          now: "2026-12-14T20:00:05.000Z",
        });

        expect(first.ok).toBe(true);
        expect(second.ok).toBe(true);
        expect(createdCount).toBe(1);
        const secondStored = await readRecords<SupportRequestRecord>("support_requests");
        expect(secondStored[0]?.ticketId).toBe("tkt_cs2_dup_1");
        expect(secondStored[0]?.status).toBe("ticket_created");
      } finally {
        rmSync(secondDir, { recursive: true, force: true });
      }
    },
  );
});
