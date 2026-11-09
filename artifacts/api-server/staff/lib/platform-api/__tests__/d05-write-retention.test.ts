import { afterEach, describe, expect, it, vi } from "vitest";
import { createWriteController, writeScopeKey } from "../d05-write-op";
import {
  retainedWrite,
  WRITE_RETENTION_MS,
  writeStorageKey,
} from "../d05-write-retention";

function session() {
  const values = new Map<string, string>();
  return {
    get length() {
      return values.size;
    },
    clear() {
      values.clear();
    },
    key(index: number) {
      return [...values.keys()][index] ?? null;
    },
    getItem(key: string) {
      return values.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      values.set(key, value);
    },
    removeItem(key: string) {
      values.delete(key);
    },
  } satisfies Storage;
}
const tenantId = "20000000-0000-4000-8000-000000000001";
const subjectId = "10000000-0000-4000-8000-000000000001";
const policyId = "30000000-0000-4000-8000-000000000001";
const input = {
  scopeKey: writeScopeKey("operator", tenantId, subjectId, "v1"),
  method: "POST" as const,
  path: "governance/api/governance/execution/jobs",
  body: { tenantId, subjectId, policyId, operation: "erase" },
};
const context = { operatorId: "operator", tenantId, resourceId: subjectId };
const identify = (wire: { id?: string }) => wire.id ?? null;
const json = (wire: unknown) => new Response(JSON.stringify(wire));
afterEach(() => vi.unstubAllGlobals());
describe("D05 per-tab unresolved write retention", () => {
  it("retains unknown operations across remount/reload, never persists step-up grants, and retries exact original body/key", async () => {
    const storage = session();
    const fetcher = vi
      .fn()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(json({ id: "job" }));
    vi.stubGlobal("fetch", fetcher);
    const first = createWriteController();
    first.restore(context, storage);
    const original = first.prepare(input);
    await first.send(identify, "secret-step-up-grant");
    expect(first.invalidate()).toBe(false);
    const raw = storage.getItem(writeStorageKey(input.scopeKey))!;
    expect(raw).not.toContain("secret-step-up-grant");
    expect(raw).not.toContain("x-step-up-token");
    expect(Object.keys(JSON.parse(raw)).sort()).toEqual(
      [
        "body",
        "idempotencyKey",
        "method",
        "path",
        "scopeKey",
        "startedAt",
        "state",
      ].sort(),
    );
    const reloaded = createWriteController();
    reloaded.restore(context, storage);
    expect(reloaded.current()).toMatchObject({
      ...input,
      state: "unknown",
      idempotencyKey: original.idempotencyKey,
    });
    expect(
      reloaded.prepare({
        ...input,
        body: { ...input.body, operation: "export" },
      }).blocked,
    ).toBe(true);
    expect(reloaded.invalidate()).toBe(false);
    expect((await reloaded.send(identify, "new-grant"))?.operation.state).toBe(
      "confirmed",
    );
    expect(fetcher.mock.calls[1][1].body).toBe(fetcher.mock.calls[0][1].body);
    expect(fetcher.mock.calls[1][1].headers["idempotency-key"]).toBe(
      fetcher.mock.calls[0][1].headers["idempotency-key"],
    );
    expect(storage.length).toBe(0);
  });
  it("treats persisted sending as unknown and blocks another mounted form in the same scope family", () => {
    const storage = session();
    const first = createWriteController();
    first.restore(context, storage);
    const second = createWriteController();
    second.restore(context, storage);
    first.prepare(input);
    expect(
      second.prepare({ ...input, path: input.path + "/other" }).blocked,
    ).toBe(true);
    expect(second.current()?.state).toBe("unknown");
  });
  it("does not use another operator or tenant namespace for retry", () => {
    const storage = session();
    const first = createWriteController();
    first.restore(context, storage);
    first.prepare(input);
    for (const other of [
      { ...context, operatorId: "other" },
      { ...context, tenantId: "other" },
    ]) {
      const next = createWriteController();
      next.restore(other, storage);
      expect(next.current()).toBeNull();
      expect(next.canRetry()).toBe(false);
    }
    expect(storage.length).toBe(1);
  });
  it.each(["operator", "tenant", "malformed", "token"])(
    "quarantines invalid/foreign %s data in this namespace without retry or silently dropping it",
    async (change) => {
      const storage = session();
      const first = createWriteController();
      first.restore(context, storage);
      const pending = first.prepare(input);
      const record = { ...retainedWrite(pending) };
      const raw =
        change === "malformed"
          ? "{"
          : JSON.stringify({
              ...record,
              ...(change === "operator"
                ? {
                    scopeKey: writeScopeKey(
                      "foreign",
                      tenantId,
                      subjectId,
                      "v1",
                    ),
                  }
                : {}),
              ...(change === "tenant"
                ? {
                    scopeKey: writeScopeKey(
                      "operator",
                      "foreign",
                      subjectId,
                      "v1",
                    ),
                  }
                : {}),
              ...(change === "token" ? { stepUpToken: "never-accepted" } : {}),
            });
      storage.setItem(writeStorageKey(input.scopeKey), raw);
      const next = createWriteController();
      next.restore(context, storage);
      expect(next.retentionIssue()).toBe("invalid_or_foreign");
      expect(next.unresolved()).toBe(true);
      expect(await next.send(identify)).toBeNull();
      expect(next.prepare(input).blocked).toBe(true);
      expect(next.invalidate()).toBe(false);
      expect(storage.getItem(writeStorageKey(input.scopeKey))).toBe(raw);
      expect(await next.acknowledgeExpired(async () => false)).toBe(false);
      expect(await next.acknowledgeExpired(async () => true)).toBe(true);
      expect(storage.length).toBe(0);
    },
  );
  it.each([-60000, WRITE_RETENTION_MS + 1])(
    "keeps expired/future records visible and forbids replay until explicit acknowledgement after a successful authoritative read (age %s)",
    async (age) => {
      const storage = session();
      const first = createWriteController();
      first.restore(context, storage);
      const pending = first.prepare(input);
      storage.setItem(
        writeStorageKey(input.scopeKey),
        JSON.stringify({
          ...retainedWrite(pending),
          startedAt: new Date(Date.now() - age).toISOString(),
        }),
      );
      const next = createWriteController();
      next.restore(context, storage);
      expect(next.retentionIssue()).toBe("expired");
      expect(next.unresolved()).toBe(true);
      expect(await next.send(identify)).toBeNull();
      expect(
        await next.recover(async () => ({ id: "job" }), "job", identify),
      ).toBeNull();
      expect(await next.acknowledgeExpired(async () => false)).toBe(false);
      expect(
        await next.acknowledgeExpired(async () => {
          throw new Error("offline");
        }),
      ).toBe(false);
      expect(storage.length).toBe(1);
      expect(await next.acknowledgeExpired(async () => true)).toBe(true);
      expect(next.unresolved()).toBe(false);
      expect(storage.length).toBe(0);
    },
  );
  it("stores only a digest for content bodies, not review text, reasons or learner artifacts; reload cannot replay them", async () => {
    const storage = session();
    const content = {
      ...input,
      path: "admin/api/admin/content-cms/packs/pack/reviews",
      body: {
        note: "sensitive learner response artifact",
        reason: "private incident",
      },
    };
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    const first = createWriteController();
    first.restore(context, storage);
    first.prepare(content);
    await first.send(identify, "private-token");
    const raw = storage.getItem(writeStorageKey(input.scopeKey))!;
    for (const secret of [
      "sensitive learner",
      "private incident",
      "private-token",
      "note",
      "reason",
    ])
      expect(raw).not.toContain(secret);
    expect(JSON.parse(raw).body).toMatchObject({
      redacted: true,
      sha256: expect.stringMatching(/^[0-9a-f]{64}$/),
    });
    const next = createWriteController();
    next.restore(context, storage);
    expect(next.retentionIssue()).toBe("metadata_only");
    expect(await next.send(identify)).toBeNull();
    expect(next.prepare(input).blocked).toBe(true);
    expect(next.invalidate()).toBe(false);
  });
  it("retains a run/cancel unknown and resolves only through a matching authoritative job read", async () => {
    const storage = session();
    const job = {
      ...input,
      path: input.path + "/" + subjectId + "/run",
      body: { tenantId },
    };
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    const first = createWriteController();
    first.restore(context, storage);
    first.prepare(job);
    await first.send(identify);
    const next = createWriteController();
    next.restore(context, storage);
    expect(
      await next.recover(async () => ({ id: "other" }), subjectId, identify),
    ).toBeNull();
    expect(
      await next.recover(async () => ({ id: subjectId }), subjectId, identify),
    ).toEqual({ id: subjectId });
    expect(next.unresolved()).toBe(false);
    expect(storage.length).toBe(0);
  });
  it("blocks new mutations when per-tab storage is unavailable", () => {
    const controller = createWriteController();
    controller.restore(context, null);
    expect(controller.retentionIssue()).toBe("storage_unavailable");
    expect(controller.prepare(input).blocked).toBe(true);
    expect(controller.canRetry()).toBe(false);
  });
  it("does not dispatch a stale content write after context changes during digest preparation", async () => {
    let finish!: (value: ArrayBuffer) => void;
    vi.stubGlobal("crypto", {
      randomUUID: () => "00000000-0000-4000-8000-000000000001",
      subtle: {
        digest: () =>
          new Promise<ArrayBuffer>((resolve) => {
            finish = resolve;
          }),
      },
    });
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    const storage = session();
    const controller = createWriteController();
    controller.restore(context, storage);
    controller.prepare({
      ...input,
      path: "admin/api/admin/content-cms/packs/pack/reviews",
      body: { note: "sensitive" },
    });
    const sending = controller.send(identify);
    controller.restore({ ...context, operatorId: "other" }, storage);
    finish(new ArrayBuffer(32));
    expect(await sending).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
    expect(controller.current()).toBeNull();
    expect(storage.length).toBe(1);
  });
});
