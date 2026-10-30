import { afterEach, describe, expect, it, vi } from "vitest";
import { createWriteController, writeScopeKey } from "../d05-write-op";
import { bffMutate } from "../client";

afterEach(() => vi.unstubAllGlobals());
const input = {
  scopeKey: writeScopeKey("operator", "tenant", "subject", "v1"),
  method: "POST" as const,
  path: "governance/api/governance/execution/jobs",
  body: {
    tenantId: "tenant",
    subjectId: "subject",
    operation: "erase",
    policyId: "p1",
  },
};
const identify = (wire: { id?: string }) =>
  typeof wire.id === "string" ? wire.id : null;
const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), { status });

describe("D05 exact write operations", () => {
  it("does not send before preparing and rejects absent bodies", async () => {
    const controller = createWriteController();
    expect(controller.current()).toBeNull();
    expect(await controller.send(identify)).toBeNull();
    expect(() => controller.prepare({ ...input, body: undefined })).toThrow(
      "write_body_required",
    );
  });
  it("retries an unknown write with the exact immutable body and key", async () => {
    const fetcher = vi
      .fn()
      .mockRejectedValueOnce(new Error("lost response"))
      .mockResolvedValueOnce(json({ id: "job1" }));
    vi.stubGlobal("fetch", fetcher);
    const controller = createWriteController();
    const body = { ...input.body };
    const prepared = controller.prepare({ ...input, body });
    body.policyId = "edited";
    expect((await controller.send(identify))?.operation.state).toBe("unknown");
    expect(controller.prepare(input).idempotencyKey).toBe(
      prepared.idempotencyKey,
    );
    expect((await controller.send(identify))?.operation).toMatchObject({
      state: "confirmed",
      receiptId: "job1",
    });
    expect(fetcher.mock.calls[0][1].body).toBe(JSON.stringify(input.body));
    expect(fetcher.mock.calls[1][1]).toEqual(fetcher.mock.calls[0][1]);
    expect(fetcher.mock.calls[0][1].headers["idempotency-key"]).toMatch(
      /^[A-Za-z0-9_.:-]{16,128}$/,
    );
    expect(await controller.send(identify)).toBeNull();
  });
  it("refuses edited inputs, paths and version scopes while sending or unknown, and edits cannot discard them", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    const controller = createWriteController();
    const first = controller.prepare(input);
    for (const replacement of [
      { ...input, body: { ...input.body, policyId: "p2" } },
      { ...input, path: input.path + "/different" },
      {
        ...input,
        scopeKey: writeScopeKey("operator", "tenant", "subject", "v2"),
      },
    ]) {
      expect(controller.prepare(replacement).blocked).toBe(true);
      expect(controller.current()).toBe(first);
    }
    expect(controller.invalidate()).toBe(false);
    await controller.send(identify);
    expect(controller.invalidate()).toBe(false);
    expect(controller.prepare({ ...input, body: {} }).blocked).toBe(true);
    expect(controller.current()?.idempotencyKey).toBe(first.idempotencyKey);
  });
  it("permits a new operation after a definitive denial or failure, not after an unknown", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(json({ error: "invalid" }, 400)),
    );
    const controller = createWriteController();
    const first = controller.prepare(input);
    await controller.send(identify);
    expect(controller.invalidate()).toBe(true);
    expect(
      controller.prepare({ ...input, body: { ...input.body, policyId: "p2" } })
        .idempotencyKey,
    ).not.toBe(first.idempotencyKey);
    expect(writeScopeKey("a:b", "c", "d", "e")).not.toBe(
      writeScopeKey("a", "b:c", "d", "e"),
    );
  });
  it.each([
    [503, "unknown"],
    [408, "unknown"],
    [403, "denied"],
    [401, "denied"],
    [409, "failed"],
    [428, "failed"],
  ] as const)("classifies HTTP %s as %s", async (status, state) => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(json({ error: "idempotency_conflict" }, status)),
    );
    const controller = createWriteController();
    controller.prepare(input);
    expect(await controller.send(identify)).toMatchObject({
      operation: { state },
      result: { status: "error", httpStatus: status },
    });
  });
  it("keeps an invalid success unknown rather than inventing a receipt", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({})));
    const controller = createWriteController();
    controller.prepare(input);
    expect((await controller.send(identify))?.operation.state).toBe("unknown");
  });
  it("does not attribute a lost create response to an arbitrary job read", async () => {
    const fetcher = vi.fn().mockRejectedValue(new Error("timeout"));
    vi.stubGlobal("fetch", fetcher);
    const controller = createWriteController();
    controller.prepare(input);
    await controller.send(identify);
    expect(
      await controller.recover(async () => ({ id: "job1" }), "job1", identify),
    ).toBeNull();
    expect(controller.current()?.state).toBe("unknown");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("recovers only from a returned receipt ID matching an authoritative read", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ id: "job1" })));
    const controller = createWriteController();
    controller.prepare(input);
    await controller.send(identify);
    expect(
      await controller.recover(async () => ({ id: "other" }), "job1", identify),
    ).toBeNull();
    expect(
      await controller.recover(
        async () => {
          throw new Error("offline");
        },
        "job1",
        identify,
      ),
    ).toBeNull();
    expect(
      await controller.recover(async () => ({ id: "job1" }), "other", identify),
    ).toBeNull();
    expect(
      await controller.recover(async () => ({ id: "job1" }), "job1", identify),
    ).toEqual({ id: "job1" });
  });
  it("prevents concurrent sends, edit and unmount from discarding a sending operation", async () => {
    let finish!: (response: Response) => void;
    vi.stubGlobal(
      "fetch",
      vi.fn(
        () =>
          new Promise<Response>((resolve) => {
            finish = resolve;
          }),
      ),
    );
    const controller = createWriteController();
    const first = controller.prepare(input);
    const sending = controller.send(identify);
    expect(await controller.send(identify)).toBeNull();
    expect(
      controller.prepare({
        ...input,
        scopeKey: writeScopeKey("operator", "tenant", "subject", "v2"),
      }).blocked,
    ).toBe(true);
    expect(controller.invalidate()).toBe(false);
    finish(json({ id: "job1" }));
    expect((await sending)?.operation).toMatchObject({
      state: "confirmed",
      idempotencyKey: first.idempotencyKey,
    });
  });
  it("ignores late recovery after a resolved operation is dismissed", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ id: "job1" })));
    const controller = createWriteController();
    controller.prepare(input);
    await controller.send(identify);
    let finish!: (value: { id: string }) => void;
    const recovering = controller.recover(
      () =>
        new Promise<{ id: string }>((resolve) => {
          finish = resolve;
        }),
      "job1",
      identify,
    );
    expect(controller.invalidate()).toBe(true);
    finish({ id: "job1" });
    expect(await recovering).toBeNull();
    expect(controller.current()).toBeNull();
  });
  it("retries with a fresh step-up token but the original body and key", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(json({ error: "step_up_required" }, 401))
      .mockResolvedValueOnce(json({ id: "job1" }));
    vi.stubGlobal("fetch", fetcher);
    const controller = createWriteController();
    controller.prepare(input);
    await controller.send(identify);
    await controller.send(identify, "grant");
    expect(fetcher.mock.calls[1][1].headers).toMatchObject({
      "x-step-up-token": "grant",
      "idempotency-key": fetcher.mock.calls[0][1].headers["idempotency-key"],
    });
    expect(fetcher.mock.calls[1][1].body).toBe(fetcher.mock.calls[0][1].body);
  });
});

describe("additive mutation transport", () => {
  it("retains legacy arguments and exposes the structured conflict code and HTTP status", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(json({ error: "idempotency_conflict" }, 409));
    vi.stubGlobal("fetch", fetcher);
    expect(
      await bffMutate("POST", input.path, input.body, "token", {
        idempotencyKey: "operation-key-123456",
      }),
    ).toEqual({
      status: "error",
      error: "idempotency_conflict",
      code: "idempotency_conflict",
      httpStatus: 409,
    });
    expect(fetcher.mock.calls[0][1].headers).toEqual({
      "content-type": "application/json",
      "x-step-up-token": "token",
      "idempotency-key": "operation-key-123456",
    });
  });
});
