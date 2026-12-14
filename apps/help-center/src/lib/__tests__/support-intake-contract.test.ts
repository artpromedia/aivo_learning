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
  it.fails(
    "authenticates as an internal service, sends structured requester fields, and stores ticket.id from { ticket: { id } }",
    async () => {
      const captured: { url: string; headers: Headers; body: Record<string, unknown> }[] = [];

      const fetchStub = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
        const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
        const headers = new Headers(init?.headers);
        const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
        captured.push({ url, headers, body });

        // Simulate admin-svc's real contract:
        //   - Reject a shared secret passed as a user Bearer JWT (401 invalid_token).
        //   - Require internal service authentication (`x-internal-key`).
        //   - Return `{ ticket: { id, subject, status } }` (routes/support.ts:433).
        if (headers.get("authorization") === `Bearer ${process.env.INTERNAL_SERVICE_TOKEN}`) {
          return new Response(JSON.stringify({ code: "invalid_token", error: "Unauthorized" }), {
            status: 401,
            headers: { "content-type": "application/json" },
          });
        }
        if (headers.get("x-internal-key") !== process.env.INTERNAL_SERVICE_TOKEN) {
          return new Response(JSON.stringify({ code: "internal_auth_required" }), {
            status: 401,
            headers: { "content-type": "application/json" },
          });
        }
        return new Response(
          JSON.stringify({
            ticket: {
              id: "tkt_cs2_0001",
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

      // 1. Credential: internal key header, never raw shared secret as Bearer JWT.
      expect(call.headers.get("x-internal-key")).toBe(process.env.INTERNAL_SERVICE_TOKEN);
      expect(call.headers.get("authorization")).toBeNull();

      // 2. Body: structured requester metadata carried alongside subject/description.
      expect(call.body).toMatchObject({
        requesterEmail: VALID_INPUT.email,
        requestId: result.ok ? result.requestId : expect.any(String),
        topic: VALID_INPUT.topic,
        role: VALID_INPUT.role,
      });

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
});
