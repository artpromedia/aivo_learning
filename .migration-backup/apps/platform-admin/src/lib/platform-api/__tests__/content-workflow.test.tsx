import { afterEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../../messages/en.json";
import {
  adaptContentDetail,
  adaptContentWorkflow,
  allowedContentActions,
  contentActionParameters,
  contentWriteMessage,
  contentWritePlan,
  initialContentActionValues,
  readContentDetailBrowser,
  readContentWorkflowBrowser,
  workflowSchema,
  type ContentAction,
  type ContentDetail,
} from "../content-lifecycle-workflow";
import { createWriteController, writeScopeKey } from "../d05-write-op";
import { ContentWorkflowClient } from "@/app/platform/content/[packId]/ContentWorkflowClient";
import { ContentActionInputs } from "@/app/platform/content/[packId]/ContentActionInputs";
vi.mock("server-only", () => ({}));
vi.mock("../server", () => ({ svcJsonMeta: vi.fn() }));
import { svcJsonMeta } from "../server";
import {
  readContentDetail,
  readContentWorkflow,
} from "../content-lifecycle-server";

const at = "2026-10-29T12:00:00Z";
const digest = "a".repeat(64);
const pack: ContentDetail = {
  id: "p",
  title: "Pack",
  version: "1.0.0",
  status: "draft",
  contentDigest: digest,
  review: {
    reviewerId: "reviewer",
    contentDigest: digest,
    packVersion: "1.0.0",
  },
};
const wire = {
  contract: "content-workflow/v1",
  packId: "p",
  version: "1.0.0",
  contentDigest: digest,
  tasks: [],
  reviews: [
    {
      id: "r",
      reviewerId: "reviewer",
      contentDigest: digest,
      version: "1.0.0",
      decision: "approved",
      decidedAt: at,
    },
  ],
  publication: null,
  serving: null,
  caller: {
    id: "publisher",
    capabilities: [
      "content.author",
      "content.review",
      "content.publish",
      "content.withdraw",
    ],
  },
  allowedActions: ["create_task", "review", "publish", "withdraw"],
  asOf: at,
};
const workflow = () => workflowSchema.parse(wire);
const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), { status });
afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});
describe("content detail and proposed workflow", () => {
  it("computes canonical pack content digest excluding review, using the stored pack", async () => {
    const raw = {
      id: "p",
      title: "Pack",
      version: "1.0.0",
      status: "draft",
      pack: { version: "1.0.0", id: "p", nested: { z: 2, a: 1 } },
    };
    const expected = createHash("sha256")
      .update('{"id":"p","nested":{"a":1,"z":2},"version":"1.0.0"}')
      .digest("hex");
    expect((await adaptContentDetail(raw)).contentDigest).toBe(expected);
    expect(
      (
        await adaptContentDetail({
          ...raw,
          pack: { ...raw.pack, review: pack.review },
        })
      ).contentDigest,
    ).toBe(expected);
    await expect(adaptContentDetail({ ...raw, id: "other" })).rejects.toThrow();
    await expect(adaptContentDetail({})).rejects.toThrow();
  });
  it("requires independent publisher, server action, capability and matching pack/workflow/review digest and version", () => {
    expect(allowedContentActions(pack, workflow())).toContain("publish");
    for (const changed of [
      { ...wire, caller: { ...wire.caller, id: "reviewer" } },
      { ...wire, contentDigest: "b".repeat(64) },
      { ...wire, version: "2.0.0" },
      {
        ...wire,
        reviews: [{ ...wire.reviews[0], contentDigest: "b".repeat(64) }],
      },
      {
        ...wire,
        reviews: [{ ...wire.reviews[0], decision: "changes_requested" }],
      },
      { ...wire, allowedActions: [] },
      { ...wire, caller: { ...wire.caller, capabilities: [] } },
    ])
      expect(
        allowedContentActions(pack, workflowSchema.parse(changed)),
      ).not.toContain("publish");
    expect(() => adaptContentWorkflow(wire, "wrong-pack")).toThrow();
    expect(() =>
      contentWritePlan(pack, { ...workflow(), version: "2" }, "publish", {}),
    ).toThrow();
  });
  it("constructs versioned/digest-bound proposed writes and validates task cells, reviews and withdrawals", () => {
    const cases = [
      [
        "create_task",
        {
          kind: "author",
          cell: {
            skillId: "s",
            gradeBand: "3",
            language: "es",
            responseMode: "aac",
          },
        },
        "tasks",
      ],
      ["review", { decision: "changes_requested", note: "Revise" }, "reviews"],
      ["publish", {}, "publications"],
      [
        "withdraw",
        { reason: "Confirmed incident", mode: "quarantine" },
        "withdrawals",
      ],
    ] as const;
    for (const [op, input, path] of cases) {
      const plan = contentWritePlan(pack, workflow(), op, input);
      expect(plan.path).toBe(`admin/api/admin/content-cms/packs/p/${path}`);
      expect(plan.body).toMatchObject({
        expectedVersion: "1.0.0",
        contentDigest: digest,
      });
    }
    expect(
      contentWritePlan(pack, workflow(), "publish", {}).body,
    ).toMatchObject({ reviewId: "r" });
    expect(() =>
      contentWritePlan(pack, workflow(), "withdraw", {
        reason: "",
        mode: "withdraw",
      }),
    ).toThrow();
    expect(() =>
      contentWritePlan(pack, workflow(), "create_task", {
        kind: "author",
        cell: {},
      }),
    ).toThrow();
    expect(() =>
      contentWritePlan(pack, workflow(), "publish", {
        expectedVersion: "injected",
      }),
    ).toThrow();
  });
  it("retries an unknown publication using the identical request and key, and recovers only its matching receipt", async () => {
    const fetcher = vi
      .fn()
      .mockRejectedValueOnce(new Error("lost response"))
      .mockResolvedValueOnce(json({ id: "publication" }));
    vi.stubGlobal("fetch", fetcher);
    const plan = contentWritePlan(
      pack,
      workflow(),
      "publish",
      contentActionParameters("publish", initialContentActionValues),
    );
    const controller = createWriteController();
    controller.prepare({
      ...plan,
      method: "POST",
      scopeKey: writeScopeKey("publisher", "platform", "p", `1.0.0:${digest}`),
    });
    const identify = (value: { id: string }) => value.id;
    expect((await controller.send(identify))?.operation.state).toBe("unknown");
    expect((await controller.send(identify))?.operation.receiptId).toBe(
      "publication",
    );
    expect(fetcher.mock.calls[1]).toEqual(fetcher.mock.calls[0]);
    expect(fetcher.mock.calls[0][0]).not.toMatch(/\/publish$/);
    expect(fetcher.mock.calls[0][1].headers["x-step-up-token"]).toBeUndefined();
    expect(
      await controller.recover(
        async () => ({ id: "other" }),
        "publication",
        identify,
      ),
    ).toBeNull();
    expect(
      await controller.recover(
        async () => ({ id: "publication" }),
        "publication",
        identify,
      ),
    ).toEqual({ id: "publication" });
  });
  it.each([
    [404, "unavailable"],
    [501, "unavailable"],
    [403, "permission_limited"],
  ])("keeps workflow HTTP %s distinct from empty", async (status, state) => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(json({}, status as number)),
    );
    expect((await readContentWorkflowBrowser("p")).state).toBe(state);
  });
  it("accepts real empty task/review arrays but rejects malformed or cross-pack success", async () => {
    expect(
      workflowSchema.parse({ ...wire, tasks: [], reviews: [] }).tasks,
    ).toEqual([]);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(json({ ...wire, packId: "other" })),
    );
    expect((await readContentWorkflowBrowser("p")).state).toBe("unavailable");
    expect((await readContentDetailBrowser("p")).state).toBe("unavailable");
  });
  it("uses real pack and proposed workflow server routes and preserves failure states", async () => {
    vi.mocked(svcJsonMeta)
      .mockResolvedValueOnce({
        ok: true,
        body: {
          id: "p",
          title: "Pack",
          version: "1.0.0",
          status: "draft",
          pack: { id: "p", version: "1.0.0" },
        },
      })
      .mockResolvedValueOnce({ ok: true, body: wire });
    expect((await readContentDetail("p")).state).toBe("ok");
    expect((await readContentWorkflow("p")).state).toBe("ok");
    expect(svcJsonMeta).toHaveBeenCalledWith(
      "admin",
      "/api/admin/content-cms/packs/p/workflow",
    );
    vi.mocked(svcJsonMeta).mockResolvedValue({
      ok: false,
      reason: "forbidden",
    });
    expect((await readContentWorkflow("p")).state).toBe("permission_limited");
    vi.mocked(svcJsonMeta).mockResolvedValue({ ok: true, body: {} });
    expect((await readContentDetail("p")).state).toBe("unavailable");
  });
  it("maps proposed denials without inventing a content step-up grant", () => {
    expect(contentWriteMessage("step_up_required", 401)).toBe(
      "stepUpUnavailable",
    );
    for (const code of [
      "reviewer_is_author",
      "publisher_is_reviewer",
      "capability_required",
    ])
      expect(contentWriteMessage(code, 403)).toBe("permission");
    for (const code of [
      "stale_version",
      "digest_mismatch",
      "review_not_approved",
    ])
      expect(contentWriteMessage(code, 409)).toBe("contentConflict");
    expect(contentWriteMessage("idempotency_key_required", 428)).toBe(
      "keyRequired",
    );
  });
  it("renders stored review as declared, serving separately, and unavailable workflow without fake empty tasks", () => {
    const render = (
      data: Parameters<typeof ContentWorkflowClient>[0]["initialWorkflow"],
    ) =>
      renderToStaticMarkup(
        <NextIntlClientProvider locale="en" timeZone="UTC" messages={messages}>
          <ContentWorkflowClient
            packId="p"
            operatorId="publisher"
            tenantId="platform"
            initialPack={{ state: "ok", data: pack, readAt: at }}
            initialWorkflow={data}
          />
        </NextIntlClientProvider>,
      );
    const html = render({ state: "ok", data: workflow(), readAt: at });
    for (const text of [
      "Pack-declared review",
      "not independent approval",
      "Serving eligibility",
      "not curriculum qualification",
      "/platform/corrections",
      "Task kind",
      "Skill ID",
      "Grade band",
      "Language",
      "Response mode",
    ])
      expect(html).toContain(text);
    expect(html).not.toContain("Operation parameters");
    const absent = render({ state: "unavailable", data: null, readAt: at });
    expect(absent).toContain("not an empty workflow");
    expect(absent).not.toContain("textarea");
  });
  it("converts typed controls to validated bodies without leaking inactive fields", () => {
    expect(
      contentActionParameters("create_task", initialContentActionValues),
    ).toEqual({ kind: "author", cell: null });
    const values = {
      ...initialContentActionValues,
      skillId: " skill ",
      gradeBand: "3",
      language: "es",
      responseMode: "aac",
      reason: "Confirmed incident",
      note: "Please revise",
    };
    expect(contentActionParameters("create_task", values)).toEqual({
      kind: "author",
      cell: {
        skillId: "skill",
        gradeBand: "3",
        language: "es",
        responseMode: "aac",
      },
    });
    expect(contentActionParameters("review", values)).toEqual({
      decision: "changes_requested",
      note: "Please revise",
    });
    expect(contentActionParameters("withdraw", values)).toEqual({
      mode: "withdraw",
      reason: "Confirmed incident",
    });
    expect(() =>
      contentActionParameters("create_task", {
        ...initialContentActionValues,
        skillId: "s",
      }),
    ).toThrow();
    for (const reason of ["", "short", "         short          "])
      expect(() =>
        contentActionParameters("withdraw", { ...values, reason }),
      ).toThrow();
    expect(() =>
      contentActionParameters("review", { ...values, note: "a".repeat(4001) }),
    ).toThrow();
  });
  it("renders typed labelled action controls, validation limits and disabled state", () => {
    const render = (action: ContentAction, disabled = false) =>
      renderToStaticMarkup(
        <NextIntlClientProvider locale="en" timeZone="UTC" messages={messages}>
          <ContentActionInputs
            action={action}
            values={initialContentActionValues}
            disabled={disabled}
            onChange={vi.fn()}
          />
        </NextIntlClientProvider>,
      );
    expect(render("create_task").match(/<input/g)).toHaveLength(4);
    expect(render("create_task")).toContain('value="author"');
    const review = render("review");
    for (const text of [
      "Review decision",
      "Review note",
      'value="changes_requested"',
      'value="approved"',
      'maxLength="4000"',
    ])
      expect(review).toContain(text);
    const withdrawal = render("withdraw", true);
    for (const text of [
      "Withdrawal mode",
      "Withdrawal reason",
      'minLength="10"',
      'required=""',
      'disabled=""',
    ])
      expect(withdrawal).toContain(text);
    expect(render("publish")).not.toMatch(/<input|<textarea|<select/);
  });
});
