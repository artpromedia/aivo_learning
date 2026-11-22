// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from "vitest";
import { downloadParentPackage } from "./parentPackageDownload";

describe("downloadParentPackage", () => {
  const origFetch = globalThis.fetch;
  const origCreateObjectURL = URL.createObjectURL;
  const origRevokeObjectURL = URL.revokeObjectURL;

  afterEach(() => {
    globalThis.fetch = origFetch;
    URL.createObjectURL = origCreateObjectURL;
    URL.revokeObjectURL = origRevokeObjectURL;
    vi.restoreAllMocks();
  });

  it("returns structured metadata from response headers", async () => {
    URL.createObjectURL = vi.fn(() => "blob:pkg");
    URL.revokeObjectURL = vi.fn();
    globalThis.fetch = vi.fn(async () => ({
      ok: true,
      status: 200,
      headers: new Headers({
        "content-type": "application/json",
        "x-iep-content-hash": "hash-from-header-1234",
        "x-export-receipt-id": "receipt-from-header-9999",
      }),
      text: async () => JSON.stringify({ planStatus: "in_force", activeVersion: { contentHash: "body-hash" } }),
    })) as unknown as typeof fetch;

    const result = await downloadParentPackage("l1");
    expect(result).toEqual({
      ok: true,
      contentHash: "hash-from-header-1234",
      receiptId: "receipt-from-header-9999",
      planStatus: "in_force",
      errorCode: null,
    });
  });

  it("falls back to JSON activeVersion.contentHash and receiptId when headers are absent", async () => {
    URL.createObjectURL = vi.fn(() => "blob:pkg");
    URL.revokeObjectURL = vi.fn();
    globalThis.fetch = vi.fn(async () => ({
      ok: true,
      status: 200,
      headers: new Headers({ "content-type": "application/json" }),
      text: async () =>
        JSON.stringify({
          planStatus: "lapsed",
          receiptId: "rcpt-body-12345678",
          activeVersion: { contentHash: "hash-from-body-5678" },
        }),
    })) as unknown as typeof fetch;

    const result = await downloadParentPackage("l1");
    expect(result).toEqual({
      ok: true,
      contentHash: "hash-from-body-5678",
      receiptId: "rcpt-body-12345678",
      planStatus: "lapsed",
      errorCode: null,
    });
  });

  it("returns structured errorCode on HTTP failure and network errors", async () => {
    globalThis.fetch = vi.fn(async () => ({
      ok: false,
      status: 403,
      json: async () => ({ error: { code: "FORBIDDEN" } }),
    })) as unknown as typeof fetch;

    expect(await downloadParentPackage("l1")).toEqual({
      ok: false,
      contentHash: null,
      receiptId: null,
      planStatus: null,
      errorCode: "FORBIDDEN",
    });

    globalThis.fetch = vi.fn(async () => {
      throw new Error("network down");
    }) as unknown as typeof fetch;

    expect(await downloadParentPackage("l1")).toEqual({
      ok: false,
      contentHash: null,
      receiptId: null,
      planStatus: null,
      errorCode: "SERVICE_UNREACHABLE",
    });
  });
});
