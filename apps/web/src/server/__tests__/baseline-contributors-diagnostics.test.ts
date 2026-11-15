/**
 * Server-side diagnosis of a failed baseline-contributor leg.
 *
 * The invite+require saga answers a failed leg honestly (HTTP 207,
 * `partial: true`, `failedLeg`, the leg's status / error / code / retryable),
 * but that composite used to exist ONLY in the response body: nothing was
 * logged, and the audit row keeps just `partial` and `failedLeg`. A parent's
 * "one step didn't finish" could therefore not be traced afterwards to a
 * requirements read, a requirements write or an invitation refusal.
 *
 * Pinned here, on the saga functions with both upstreams stubbed at the fetch
 * boundary:
 *  - every partial composite writes exactly ONE structured line
 *    (`baseline_contributors.leg_failed`) carrying the operation, the reported
 *    leg, the upstream call that failed, its status and structured code, the
 *    retry classification and the upstream's request id;
 *  - the line is PII-free: no learner id, email, token, URL or upstream error
 *    text, and a code or request id that is not a plain machine token is
 *    dropped;
 *  - a complete composite writes nothing;
 *  - the composite itself is unchanged (the response contract), and a logger
 *    failure never changes it.
 * Every id, address and token below is synthetic.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  compositeAuditDetails,
  inviteAndRequire,
  patchRequirement,
  remindContributor,
  replaceContributor,
  type SagaContext,
} from "../services/assessment/baselineContributors";

const FAMILY = "http://family-svc.diag.test";
const ASSESSMENT = "http://assessment-svc.diag.test";
const LEARNER = "diag-learner-7f3a";
const EMAIL = "contributor.synthetic@example.test";
const TOKEN = "synthetic-parent-token-do-not-log";
const ctx: SagaContext = { familyBase: FAMILY, assessmentBase: ASSESSMENT, token: TOKEN };

const INVITE_URL = `${FAMILY}/api/learners/${LEARNER}/team/teachers/invite`;
const REQUIREMENTS_URL = `${ASSESSMENT}/api/assessments/baseline/${LEARNER}/requirements`;

const reply = (status: number, body: unknown, requestId?: string) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...(requestId ? { "x-request-id": requestId } : {}) },
  });

type Route = (method: string) => Response;

/** Upstream stub keyed by URL prefix; an unrouted call fails the case loudly. */
function stubUpstreams(routes: Record<string, Route>) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const match = Object.keys(routes).find((prefix) => url.startsWith(prefix));
      if (!match) throw new Error(`unexpected upstream call ${url}`);
      return routes[match]!(init?.method ?? "GET");
    }),
  );
}

const invited = () => reply(201, { id: "rel-diag-1", userId: null, status: "PENDING" }, "family-req-ok");
const PARENT_REQUIREMENT = {
  id: "req-diag-1",
  evidenceType: "teacher_assessment",
  relationshipRole: "teacher",
  relationshipId: "rel-diag-old",
  required: true,
  source: "parent",
};
const requirementsRead = () => reply(200, { requirements: [PARENT_REQUIREMENT] }, "assessment-req-read-ok");

/** The structured lines written through logEvent at warn level, parsed. */
function captureWarnLines() {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const info = vi.spyOn(console, "log").mockImplementation(() => {});
  return {
    lines: () => warn.mock.calls.map(([line]) => JSON.parse(String(line)) as Record<string, unknown>),
    raw: () => warn.mock.calls.map(([line]) => String(line)).join("\n"),
    otherLevels: () => error.mock.calls.length + info.mock.calls.length,
  };
}

const FIELDS = ["ts", "level", "msg", "operation", "leg", "step", "status", "code", "retryable", "requestId", "correlationId"];

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("baseline-contributor leg failures are diagnosable server-side", () => {
  it("a failed requirements WRITE logs one line with the leg, step, status, retryable and upstream request id", async () => {
    stubUpstreams({
      [INVITE_URL]: invited,
      [REQUIREMENTS_URL]: (method) =>
        method === "GET"
          ? requirementsRead()
          : reply(500, { error: `could not store the requirement for ${EMAIL}` }, "8f0c1d2e-aaaa-4bbb-8ccc-1234567890ab"),
    });
    const log = captureWarnLines();

    const result = await inviteAndRequire(ctx, { learnerId: LEARNER, role: "teacher", email: EMAIL });

    // The response contract is untouched: exactly the fields the leg always carried.
    expect(result.partial).toBe(true);
    expect(result.failedLeg).toBe("requirement");
    expect(result.retryable).toBe(true);
    expect(JSON.parse(JSON.stringify(result.requirement))).toEqual({
      ok: false,
      status: 500,
      error: `could not store the requirement for ${EMAIL}`,
      retryable: true,
    });

    expect(log.lines()).toHaveLength(1);
    const [line] = log.lines();
    expect(Object.keys(line!).sort()).toEqual([...FIELDS].sort());
    expect(line).toMatchObject({
      level: "warn",
      msg: "baseline_contributors.leg_failed",
      operation: "invite",
      leg: "requirement",
      step: "requirements_write_failed",
      status: 500,
      code: null,
      retryable: true,
      requestId: "8f0c1d2e-aaaa-4bbb-8ccc-1234567890ab",
    });
    expect(log.otherLevels()).toBe(0);
  });

  it("a failed requirements READ is told apart from a write by its step", async () => {
    stubUpstreams({
      [INVITE_URL]: invited,
      [REQUIREMENTS_URL]: () => reply(503, { error: "service unavailable" }, "assessment-req-read-503"),
    });
    const log = captureWarnLines();

    const result = await inviteAndRequire(ctx, { learnerId: LEARNER, role: "teacher", email: EMAIL });

    expect(result.failedLeg).toBe("requirement");
    expect(log.lines()).toHaveLength(1);
    expect(log.lines()[0]).toMatchObject({
      operation: "invite",
      leg: "requirement",
      step: "requirements_read_failed",
      status: 503,
      retryable: true,
      requestId: "assessment-req-read-503",
    });
  });

  it("a structured invitation refusal keeps its code and reads as not retryable", async () => {
    stubUpstreams({
      [INVITE_URL]: () =>
        reply(
          403,
          { error: "Plan does not include this role", code: "LEARNER_RELATIONSHIP_ROLE_NOT_INCLUDED", recommendedPlanId: "pro" },
          "family-req-denied",
        ),
    });
    const log = captureWarnLines();

    const result = await inviteAndRequire(ctx, { learnerId: LEARNER, role: "teacher", email: EMAIL });

    expect(result).toMatchObject({ partial: true, failedLeg: "invitation", retryable: false });
    expect(log.lines()).toHaveLength(1);
    expect(log.lines()[0]).toMatchObject({
      operation: "invite",
      leg: "invitation",
      step: "invitation_failed",
      status: 403,
      code: "LEARNER_RELATIONSHIP_ROLE_NOT_INCLUDED",
      retryable: false,
      requestId: "family-req-denied",
    });
  });

  it("an unreachable upstream logs no status and no request id, and never the transport error text", async () => {
    stubUpstreams({
      [INVITE_URL]: invited,
      [REQUIREMENTS_URL]: () => {
        throw new Error(`connect ECONNREFUSED 10.0.0.7:3004 while calling ${REQUIREMENTS_URL}`);
      },
    });
    const log = captureWarnLines();

    const result = await inviteAndRequire(ctx, { learnerId: LEARNER, role: "teacher", email: EMAIL });

    expect(result).toMatchObject({ partial: true, failedLeg: "requirement", retryable: true });
    expect(log.lines()).toHaveLength(1);
    expect(log.lines()[0]).toMatchObject({
      leg: "requirement",
      step: "requirements_read_failed",
      status: null,
      code: null,
      retryable: true,
      requestId: null,
    });
    expect(log.raw()).not.toContain("ECONNREFUSED");
    expect(log.raw()).not.toContain("10.0.0.7");
  });

  it("the line is PII-free: no learner id, email, token, URL or upstream error text; unsafe tokens are dropped", async () => {
    stubUpstreams({
      [INVITE_URL]: () =>
        reply(
          409,
          { error: `${EMAIL} is already on the care team of ${LEARNER}`, code: `duplicate for ${EMAIL}` },
          `trace ${EMAIL}`,
        ),
    });
    const log = captureWarnLines();

    await inviteAndRequire(ctx, { learnerId: LEARNER, role: "teacher", email: EMAIL });

    expect(log.lines()).toHaveLength(1);
    expect(log.lines()[0]).toMatchObject({ leg: "invitation", step: "invitation_failed", status: 409, code: null, requestId: null });
    const raw = log.raw();
    for (const secret of [LEARNER, EMAIL, "example.test", TOKEN, FAMILY, ASSESSMENT, "already on the care team"]) {
      expect(raw).not.toContain(secret);
    }
  });

  it("an over-long code or request id is dropped rather than truncated", async () => {
    stubUpstreams({
      [INVITE_URL]: () => reply(403, { error: "denied", code: "C".repeat(81) }, "r".repeat(129)),
    });
    const log = captureWarnLines();

    await inviteAndRequire(ctx, { learnerId: LEARNER, role: "teacher", email: EMAIL });

    expect(log.lines()[0]).toMatchObject({ status: 403, code: null, requestId: null });
  });

  it("a complete composite writes nothing", async () => {
    stubUpstreams({
      [INVITE_URL]: invited,
      [REQUIREMENTS_URL]: (method) =>
        method === "GET"
          ? requirementsRead()
          : reply(200, { requirements: [{ ...PARENT_REQUIREMENT, relationshipId: "rel-diag-1" }], changed: true }),
    });
    const log = captureWarnLines();

    const result = await inviteAndRequire(ctx, { learnerId: LEARNER, role: "teacher", email: EMAIL });

    expect(result.partial).toBe(false);
    expect(result.failedLeg).toBeUndefined();
    expect(log.lines()).toHaveLength(0);
    expect(log.otherLevels()).toBe(0);
  });

  it("a failure the BFF decides itself (requirement not found) is logged with its own reason", async () => {
    stubUpstreams({ [REQUIREMENTS_URL]: requirementsRead });
    const log = captureWarnLines();

    const result = await patchRequirement(ctx, { learnerId: LEARNER, requirementId: "req-diag-missing", required: false });

    expect(result).toMatchObject({ partial: true, failedLeg: "requirement", retryable: false });
    expect(log.lines()).toHaveLength(1);
    expect(log.lines()[0]).toMatchObject({
      operation: "update",
      leg: "requirement",
      step: "requirement_not_found",
      status: 404,
      code: null,
      retryable: false,
      requestId: null,
    });
  });

  it("a failed reminder is logged under the remind operation", async () => {
    stubUpstreams({
      [REQUIREMENTS_URL]: requirementsRead,
      [`${FAMILY}/api/learners/${LEARNER}/team/invitations/rel-diag-old/resend`]: () =>
        reply(502, { error: "mail gateway" }, "family-req-resend-502"),
    });
    const log = captureWarnLines();

    const result = await remindContributor(ctx, { learnerId: LEARNER, requirementId: "req-diag-1" });

    expect(result).toMatchObject({ partial: true, failedLeg: "invitation", retryable: true });
    expect(log.lines()).toHaveLength(1);
    expect(log.lines()[0]).toMatchObject({
      operation: "remind",
      leg: "invitation",
      step: "reminder_failed",
      status: 502,
      requestId: "family-req-resend-502",
    });
  });

  it("a replace keeps the failed call's diagnostics through the revoke copy, and names a failed revoke", async () => {
    const cancelUrl = `${FAMILY}/api/learners/${LEARNER}/team/invitations/rel-diag-old/cancel`;
    stubUpstreams({
      [REQUIREMENTS_URL]: requirementsRead,
      [cancelUrl]: () => reply(200, { cancelled: true }, "family-req-cancel-ok"),
      [INVITE_URL]: () => reply(500, { error: "internal" }, "family-req-invite-500"),
    });
    const log = captureWarnLines();

    const replaced = await replaceContributor(ctx, { learnerId: LEARNER, requirementId: "req-diag-1", email: EMAIL });

    expect(replaced).toMatchObject({ partial: true, failedLeg: "invitation" });
    // The composite still carries the revoke outcome it always carried.
    expect(replaced.invitation).toMatchObject({ ok: false, status: 500, revokedPrevious: { attempted: true, cancelled: true } });
    expect(log.lines()).toHaveLength(1);
    expect(log.lines()[0]).toMatchObject({
      operation: "replace",
      leg: "invitation",
      step: "invitation_failed",
      status: 500,
      retryable: true,
      requestId: "family-req-invite-500",
    });

    vi.unstubAllGlobals();
    stubUpstreams({
      [REQUIREMENTS_URL]: requirementsRead,
      [cancelUrl]: () => reply(500, { error: "internal" }, "family-req-cancel-500"),
    });
    await replaceContributor(ctx, { learnerId: LEARNER, requirementId: "req-diag-1", email: EMAIL });

    expect(log.lines()).toHaveLength(2);
    expect(log.lines()[1]).toMatchObject({
      operation: "replace",
      leg: "invitation",
      step: "revoke_failed",
      status: 500,
      requestId: "family-req-cancel-500",
    });
  });

  it("a logger failure never changes the composite the caller receives", async () => {
    stubUpstreams({
      [INVITE_URL]: invited,
      [REQUIREMENTS_URL]: () => reply(500, { error: "internal" }, "assessment-req-500"),
    });
    vi.spyOn(console, "warn").mockImplementation(() => {
      throw new Error("log sink unavailable");
    });

    const result = await inviteAndRequire(ctx, { learnerId: LEARNER, role: "teacher", email: EMAIL });

    expect(result).toMatchObject({ partial: true, failedLeg: "requirement", retryable: true });
    expect(result.requirement).toMatchObject({ ok: false, status: 500, error: "internal", retryable: true });
  });

  it("joins the line to the BFF correlation id, and drops one that is not a plain token (C7)", async () => {
    const routes = {
      [INVITE_URL]: invited,
      [REQUIREMENTS_URL]: (method: string) => (method === "GET" ? requirementsRead() : reply(500, { error: "internal" }, "assessment-req-500")),
    };
    stubUpstreams(routes);
    const log = captureWarnLines();
    await inviteAndRequire({ ...ctx, correlationId: "cid_mabc123_0f9e8d7c" }, { learnerId: LEARNER, role: "teacher", email: EMAIL });
    await inviteAndRequire({ ...ctx, correlationId: `cid for ${EMAIL}` }, { learnerId: LEARNER, role: "teacher", email: EMAIL });
    await inviteAndRequire(ctx, { learnerId: LEARNER, role: "teacher", email: EMAIL });
    expect(log.lines().map((l) => l.correlationId)).toEqual(["cid_mabc123_0f9e8d7c", null, null]);
    expect(log.raw()).not.toContain(EMAIL);
  });
});

describe("the baseline-contributor audit row (C7)", () => {
  it("names each leg's outcome and the correlation id beyond partial and failedLeg, in machine tokens only", async () => {
    stubUpstreams({
      [INVITE_URL]: invited,
      [REQUIREMENTS_URL]: (method) =>
        method === "GET"
          ? requirementsRead()
          : reply(409, { error: `requirement for ${EMAIL} conflicts`, code: "requirement_conflict" }, "assessment-req-409"),
    });
    captureWarnLines();
    const result = await inviteAndRequire(ctx, { learnerId: LEARNER, role: "teacher", email: EMAIL });

    const details = compositeAuditDetails(result, "cid_mabc123_0f9e8d7c");
    expect(details).toEqual({
      partial: true,
      failedLeg: "requirement",
      retryable: false,
      legs: {
        invitation: { ok: true, status: 201, step: null, code: null, retryable: null, requestId: null },
        requirement: {
          ok: false,
          status: 409,
          step: "requirements_write_failed",
          code: "requirement_conflict",
          retryable: false,
          requestId: "assessment-req-409",
        },
      },
      correlationId: "cid_mabc123_0f9e8d7c",
    });
    const raw = JSON.stringify(details);
    for (const secret of [EMAIL, LEARNER, TOKEN, FAMILY, ASSESSMENT, "conflicts", "rel-diag-1"]) {
      expect(raw).not.toContain(secret);
    }
  });

  it("states a leg the saga never reached as null, and keeps partial and failedLeg as before", () => {
    const details = compositeAuditDetails({ invitation: null, requirement: null, partial: false });
    expect(details).toEqual({
      partial: false,
      failedLeg: null,
      retryable: null,
      legs: { invitation: null, requirement: null },
      correlationId: null,
    });
  });
});
