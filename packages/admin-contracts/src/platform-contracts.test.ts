import { describe, expect, it } from "vitest";
import * as contracts from "./index.js";

const at = "2026-01-01T00:00:00Z";
const id = "7558392c-a3f4-42b1-b031-333e5395194a";
const other = "87ac534a-62bb-40b9-92b7-a049e27c16d1";
const reason = "Verified support request";
const source = (data: unknown, state = "ok") => ({
  source: "owner.v1",
  readAt: at,
  sourceAsOf: null,
  state,
  data,
  reasonCode: null,
  missingSources: [],
});
const missing = { ...source(null, "not_configured"), reasonCode: "no_owner" };
const partial = (data: unknown) => ({ ...source(data, "partial"), missingSources: ["upstream"] });
const page = (...items: unknown[]) => ({ items, nextCursor: null });

describe("platform source honesty", () => {
  const count = contracts.platformBadgeCountSchema;
  it("covers every shared read state", () => {
    expect(contracts.platformSourceStateSchema.options).toEqual(contracts.ADMIN_READ_STATES);
    const one = { count: 1 };
    for (const sample of [
      source(one),
      source({ count: 0 }, "empty"),
      partial(one),
      { ...source(one, "estimated"), reasonCode: "model_v1" },
      { ...source(one, "stale"), sourceAsOf: at },
      missing,
      { ...missing, state: "permission_limited" },
      { ...missing, state: "unavailable" },
    ])
      expect(count.parse(sample)).toEqual(sample);
  });
  it.each(["not_configured", "unavailable", "permission_limited"])(
    "blocks %s data and missing reasons",
    (state) => {
      expect(count.safeParse({ ...missing, state, data: { count: 0 } }).success).toBe(false);
      expect(count.safeParse(source(null, state)).success).toBe(false);
    },
  );
  it("rejects contradictory observations and free-form diagnostics", () => {
    for (const sample of [
      source(null),
      source({ count: 0 }),
      source({ count: 1 }, "empty"),
      source(null, "empty"),
      source({ count: -1 }),
      source({ count: 1.25 }),
      source({ count: 2 ** 53 }),
      ...["stale", "estimated", "partial"].map((s) => source({ count: 1 }, s)),
      { ...source({ count: 1 }), sourceAsOf: "2027-01-01T00:00:00Z" },
      { ...missing, reasonCode: "private@example.test" },
      { ...missing, diagnostics: "private" },
      { ...partial({ count: 1 }), state: "ok" },
    ])
      expect(count.safeParse(sample).success).toBe(false);
  });
  it("does not create unauthorized badges or a partial unread total", () => {
    const shape = contracts.platformBadgeResponseSchema;
    expect(shape.parse({})).toEqual({});
    expect(shape.safeParse({ total: source({ count: 1 }) }).success).toBe(false);
    expect(shape.safeParse({ notificationsUnread: partial({ count: 1 }) }).success).toBe(false);
  });
});

describe("scoped notifications", () => {
  const notice = { at, ref: "evt-1", messageKey: "audit.review", tone: "warn", read: false, target: "audit" };
  const query = contracts.platformNotificationQuerySchema.parse({
    filter: "unread",
    tone: "warn",
    limit: "1",
  });
  const feed = contracts.platformNotificationFeedFor(query, ["audit"]);
  it("binds both source visibility and filters", () => {
    const value = { audit: source([notice]), nextCursor: null };
    expect(feed.parse(value)).toEqual(value);
    expect(feed.safeParse({ ...value, incidents: missing }).success).toBe(false);
    for (const override of [
      { read: true },
      { tone: "info" },
      { target: "security" },
      { messageKey: "incident.open", target: "security" },
      { title: "sensitive" },
      { actorEmail: "operator@example.test" },
      { ref: "../x" },
    ])
      expect(feed.safeParse({ ...value, audit: source([{ ...notice, ...override }]) }).success).toBe(false);
    expect(feed.safeParse({ ...value, audit: source([notice, { ...notice, ref: "evt-2" }]) }).success).toBe(
      false,
    );
    expect(feed.safeParse({ ...value, audit: source([], "empty"), nextCursor: "cursor" }).success).toBe(
      false,
    );
  });
  it("limits pagination and refuses actor or scope overrides", () => {
    const query = contracts.platformNotificationQuerySchema;
    expect(query.parse({})).toEqual({ filter: "all", limit: 20 });
    for (const limit of [null, true, [1], "1e1", "0x10", 51, 0, "1.2", ""])
      expect(query.safeParse({ limit }).success).toBe(false);
    for (const bad of [{ tenantId: id }, { operator: id }, { cursor: "" }, { role: "super" }])
      expect(query.safeParse(bad).success).toBe(false);
  });
});

describe("record isolation", () => {
  it("rejects substitutions of tenant, section and seat cap meaning", () => {
    const schema = contracts.platformTenantSectionFor({ tenantId: id }, { section: "overview" });
    const row = { id, name: "Example", type: "school", licensingTier: null, status: null };
    const valid = { section: "overview", result: source(row) };
    expect(schema.parse(valid)).toEqual(valid);
    expect(schema.safeParse({ ...valid, result: source({ ...row, id: other }) }).success).toBe(false);
    expect(schema.safeParse({ section: "seats", result: missing }).success).toBe(false);
    expect(
      contracts.platformTenantSectionSchema.safeParse({
        section: "seats",
        result: source({ used: 1, allocated: null, cap: 10, capMode: "unknown" }),
      }).success,
    ).toBe(false);
    expect(contracts.platformTenantQuerySchema.safeParse({ section: "billing", cursor: "abc" }).success).toBe(
      false,
    );
  });
  it("permits verified metadata only in learner context", () => {
    const row = { caseRef: id, status: "open", priority: "high", updatedAt: at };
    expect(contracts.platformCaseContextSchema.parse(source(page(row))).data?.items).toEqual([row]);
    expect(
      contracts.platformCaseContextSchema.safeParse(source(page({ ...row, learnerId: other }))).success,
    ).toBe(false);
    const exact = { q: id, kinds: ["learner"], caseRef: "case-1", reasonRef: "purpose-1" };
    expect(contracts.platformSearchBodySchema.parse(exact).q).toBe(id);
    for (const override of [
      { q: "Jane" },
      { caseRef: undefined },
      { reasonRef: undefined },
      { kinds: ["learner", "tenant"] },
      { operator: id },
    ]) {
      expect(contracts.platformSearchBodySchema.safeParse({ ...exact, ...override }).success).toBe(false);
    }
  });
  it("binds search hits to exact authorized destinations", () => {
    const schema = contracts.platformSearchResultFor({ q: "test", kinds: ["case", "tenant"], limit: 15 }, [
      "case",
    ]);
    const hit = { ref: id, label: "Case", href: "/platform/support?record=" + id };
    const response = (kind: string, href: string) => ({
      groups: [{ kind, result: source([{ ...hit, href }]) }],
      nextCursor: null,
    });
    expect(schema.safeParse(response("case", hit.href)).success).toBe(true);
    expect(schema.safeParse(response("tenant", "/platform/tenants?record=" + id)).success).toBe(false);
    for (const href of [
      "https://outside.test",
      "//outside.test",
      "/platform/support?record=" + other,
      hit.href + "&actor=x",
      "/platform/tenants?record=" + id,
    ]) {
      expect(schema.safeParse(response("case", href)).success).toBe(false);
    }
    expect(
      contracts.platformSearchResultSchema.safeParse(response("learner", "/platform/learners?record=" + id))
        .success,
    ).toBe(false);
  });
});

describe("private workspace", () => {
  it("allows private filters and rejects team access, URL labels and saved queries", () => {
    const view = {
      surface: "jobs",
      label: "Failed jobs",
      visibility: "private",
      columns: ["status"],
      query: {
        pageSize: 25,
        sort: null,
        filters: [{ field: "status", op: "eq", value: "failed" }],
        search: "",
        tab: "",
      },
    };
    const shape = contracts.platformSavedViewSchema;
    expect(shape.parse(view)).toEqual(view);
    for (const override of [
      { ownerId: id },
      { visibility: "team" },
      { label: "https://outside.test" },
      { columns: ["status", "status"] },
      { query: { ...view.query, search: "Mary" } },
    ]) {
      expect(shape.safeParse({ ...view, ...override }).success).toBe(false);
    }
  });
  it("requires explicit history opt-in and excludes learner references", () => {
    const prefs = contracts.platformPreferencesSchema.parse({ density: "dense", theme: "light" });
    expect(prefs.trackRecent).toBe(false);
    const value = {
      preferences: source(prefs),
      pins: source([], "empty"),
      recents: source([{ kind: "tenant", ref: id }]),
    };
    expect(contracts.platformWorkspaceSchema.safeParse(value).success).toBe(false);
    expect(
      contracts.platformWorkspaceSchema.safeParse({
        ...value,
        preferences: source({ ...prefs, trackRecent: true }),
      }).success,
    ).toBe(true);
    expect(
      contracts.platformWorkspaceEditSchema.safeParse({
        action: "recent",
        target: { kind: "learner", ref: id },
      }).success,
    ).toBe(false);
  });
});

describe("owner decisions and evidence", () => {
  it("requires revision, idempotency and a complete receipt independently", () => {
    const headers = { idempotencyKey: id, expectedVersion: "v2" };
    expect(contracts.platformProofHeadersSchema.parse(headers)).toEqual(headers);
    expect(contracts.platformProofHeadersSchema.safeParse({ ...headers, approved: true }).success).toBe(
      false,
    );
    expect(contracts.platformProofHeadersSchema.safeParse({ idempotencyKey: id }).success).toBe(false);
    const receipt = {
      operationId: id,
      actionKey: "pilot.end",
      actor: { id: other, displayName: null },
      impersonator: null,
      at,
      result: "ok",
      auditStatus: "pending",
      deliveryStatus: "none",
    };
    const value = { resourceRef: other, version: "v3", receipt };
    expect(contracts.platformMutationOutcomeSchema.parse(value)).toEqual(value);
    expect(
      contracts.platformMutationOutcomeSchema.safeParse({
        ...value,
        receipt: { ...receipt, actor: undefined },
      }).success,
    ).toBe(false);
    expect(
      contracts.platformMutationOutcomeSchema.safeParse({
        ...value,
        receipt: { ...receipt, token: "secret" },
      }).success,
    ).toBe(false);
  });
  it("distinguishes conversion from ending and templates from delivery", () => {
    const pilot = { action: "convert", subscriptionId: id, reason };
    expect(contracts.platformPilotDecisionSchema.safeParse(pilot).success).toBe(false);
    expect(contracts.platformPilotDecisionSchema.safeParse({ ...pilot, orderId: other }).success).toBe(true);
    expect(
      contracts.platformPilotDecisionSchema.safeParse({ ...pilot, action: "end", orderId: other }).success,
    ).toBe(false);
    const send = { action: "send", draftId: id, reason };
    expect(contracts.platformRecoveryCommandSchema.parse(send)).toEqual(send);
    expect(
      contracts.platformRecoveryCommandSchema.safeParse({ ...send, recipient: "other@example.test" }).success,
    ).toBe(false);
    const delivered = { version: "1", state: "delivered", deliveryAt: null, template: "late", draftId: id };
    expect(contracts.platformRecoveryStateSchema.safeParse(source(delivered)).success).toBe(false);
  });
  it("does not accept a caller's approval or unverified rollout", () => {
    const advance = { action: "advance", approvalId: id, digest: "sha256-abc", reason };
    expect(contracts.platformFlagIntentSchema.parse(advance)).toEqual(advance);
    expect(contracts.platformFlagIntentSchema.safeParse({ ...advance, approved: true }).success).toBe(false);
    const flag = {
      version: "1",
      enabled: true,
      share: 50,
      observedShare: 25,
      verifiedAt: at,
      state: "verified",
      history: [],
      truncated: false,
    };
    expect(contracts.platformFlagStateSchema.safeParse(source(flag)).success).toBe(false);
    expect(contracts.platformFlagStateSchema.safeParse(source({ ...flag, observedShare: 50 })).success).toBe(
      true,
    );
  });
  it("never accepts support write authority, a token or an expired active projection", () => {
    const start = { consentRequestId: id, reason };
    expect(contracts.platformStartViewSchema.parse(start)).toEqual(start);
    for (const extra of [{ allowWrites: true }, { learnerId: other }, { actor: id }])
      expect(contracts.platformStartViewSchema.safeParse({ ...start, ...extra }).success).toBe(false);
    const projection = { caseRef: id, state: "active", expiresAt: "2026-01-01T00:05:00Z", mode: "read_only" };
    expect(contracts.platformViewProjectionSchema.parse(source(projection)).data).toEqual(projection);
    for (const extra of [{ expiresAt: at }, { mode: "write" }, { token: "private" }])
      expect(
        contracts.platformViewProjectionSchema.safeParse(source({ ...projection, ...extra })).success,
      ).toBe(false);
  });
});

describe("Intelligence", () => {
  it("keeps ordered stages separate and blocks incomplete clearance or alert counts", () => {
    const stages = contracts.platformPipelineStageSchema.options.map((stage) => ({ stage, result: missing }));
    const shape = contracts.platformPipelineResponseSchema;
    expect(shape.parse({ stages })).toEqual({ stages });
    expect(shape.safeParse({ stages: [...stages].reverse() }).success).toBe(false);
    const replace = (stage: string, result: unknown) =>
      shape.safeParse({ stages: stages.map((v) => (v.stage === stage ? { stage, result } : v)) }).success;
    expect(replace("sync", partial({ count: 1, worst: "clear" }))).toBe(false);
    expect(replace("sync", source({ count: 0, worst: "critical" }, "empty"))).toBe(false);
    expect(replace("sync", source({ count: 0, worst: null }, "empty"))).toBe(true);
    expect(replace("alerts", partial({ count: 1, worst: "high" }))).toBe(false);
  });
  it("preserves unconfigured policy siblings and excludes holdout contents", () => {
    const planner = source({ revision: "v1", verifiedAt: at, mode: "shadow", decision: "hold" });
    const policy = { planner, ranker: missing };
    expect(contracts.platformPolicyResponseSchema.parse(policy)).toEqual(policy);
    const row = { ref: "test", version: null, state: "ready", signed: null, checkedAt: null };
    const shape = contracts.platformEvaluationResponseSchema;
    expect(shape.safeParse({ section: "holdouts", result: source(page(row)) }).success).toBe(true);
    expect(
      shape.safeParse({ section: "holdouts", result: source(page({ ...row, examples: [] })) }).success,
    ).toBe(false);
  });
});

describe("request-bound validators", () => {
  it("rejects a forbidden badge even when its data is missing", () => {
    const shape = contracts.platformBadgeResponseFor(["jobsFailed"]);
    expect(shape.safeParse({ jobsFailed: missing }).success).toBe(true);
    expect(shape.safeParse({ securityOpen: missing }).success).toBe(false);
  });
  it("pins the requested registry section and page size", () => {
    const shape = contracts.platformEvaluationResponseFor({ section: "suites", limit: 1 });
    expect(shape.safeParse({ section: "checks", result: missing }).success).toBe(false);
    const row = { ref: "item", state: "pending", version: null, checkedAt: null, signed: null };
    expect(
      shape.safeParse({ section: "suites", result: source(page(row, { ...row, ref: "second" })) }).success,
    ).toBe(false);
  });
  it("rejects substituted authority, action and target in mutation evidence", () => {
    const shape = contracts.platformMutationOutcomeFor({
      actionKey: "pilot.end",
      actorId: id,
      impersonatorId: null,
      resourceRef: other,
    });
    const receipt = {
      operationId: "op-1",
      actionKey: "pilot.end",
      actor: { id, displayName: null },
      impersonator: null,
      at,
      result: "ok",
      auditStatus: "confirmed",
      deliveryStatus: "none",
    };
    const value = { resourceRef: other, version: "v3", receipt };
    expect(shape.parse(value)).toEqual(value);
    expect(shape.safeParse({ ...value, resourceRef: id }).success).toBe(false);
    for (const override of [
      { actionKey: "pilot.convert" },
      { actor: { id: other, displayName: null } },
      { impersonator: { id: other, displayName: null } },
    ]) {
      expect(shape.safeParse({ ...value, receipt: { ...receipt, ...override } }).success).toBe(false);
    }
  });
  it("requires the owner to admit saved columns, sort keys and filter values", () => {
    const shape = contracts.platformSavedViewFor({
      surface: "jobs",
      columns: ["status"],
      tabs: ["failed"],
      allowsFilter: (f) => f.field === "status" && f.op === "eq" && f.value === "failed",
    });
    const query = {
      pageSize: 25,
      sort: null,
      filters: [{ field: "status", op: "eq", value: "failed" }],
      search: "",
      tab: "failed",
    };
    const view = { surface: "jobs", label: "Failures", visibility: "private", columns: ["status"], query };
    expect(shape.parse(view)).toEqual(view);
    expect(shape.safeParse({ ...view, columns: ["email"] }).success).toBe(false);
    expect(
      shape.safeParse({ ...view, query: { ...query, sort: { columnKey: "actor", dir: "asc" } } }).success,
    ).toBe(false);
    expect(
      shape.safeParse({
        ...view,
        query: { ...query, filters: [{ field: "status", op: "eq", value: "private" }] },
      }).success,
    ).toBe(false);
  });
});
