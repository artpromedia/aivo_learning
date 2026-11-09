import { beforeEach, describe, expect, it, vi } from "vitest";

const transport = vi.hoisted(() => ({
  viaService: vi.fn(),
  viaServiceWrite: vi.fn(),
  fixtureFallbackEnabled: vi.fn(() => false),
}));

vi.mock("../wire/transport", () => transport);

import { revalidateContent } from "../index";

describe("revalidateContent", () => {
  beforeEach(() => {
    transport.viaServiceWrite.mockReset();
    transport.viaServiceWrite.mockImplementation(async (_service, _path, init, adapt) => {
      const versions = (init as { body: { contentVersions: string[] } }).body.contentVersions;
      const wire = { asOf: "2026-10-17T00:00:00.000Z", results: versions.map((contentVersion) => ({ contentVersion, status: "serving" })) };
      return { status: "success", data: (adapt as (value: typeof wire) => typeof wire)(wire) };
    });
  });

  it("deduplicates versions and chunks requests at 200", async () => {
    const versions = Array.from({ length: 201 }, (_, index) => `cv-${index}`);
    const result = await revalidateContent([...versions, versions[0]]);

    expect(result.status).toBe("success");
    expect(transport.viaServiceWrite).toHaveBeenCalledTimes(2);
    const first = transport.viaServiceWrite.mock.calls[0]?.[2] as { body: { contentVersions: string[] } };
    const second = transport.viaServiceWrite.mock.calls[1]?.[2] as { body: { contentVersions: string[] } };
    expect(first.body.contentVersions).toHaveLength(200);
    expect(second.body.contentVersions).toEqual(["cv-200"]);
    expect((result.data?.results ?? [])).toHaveLength(201);
  });
});
