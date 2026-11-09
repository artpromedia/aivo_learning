import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import {
  ArtifactImmutabilityError,
  InMemoryArtifactStorage,
  LocalDirArtifactStorage,
  artifactStorageKey,
  sha256OfBuffer,
} from "./storage.js";

const dir = mkdtempSync(path.join(tmpdir(), "curriculum-sync-storage-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const SHA = sha256OfBuffer(Buffer.from("content"));

describe("artifact storage", () => {
  it("keys are content-addressed and grammar-validated", () => {
    expect(artifactStorageKey("us-ccss-csp", "raw", SHA)).toBe(
      `curriculum-sync/us-ccss-csp/raw/${SHA}.json`,
    );
    expect(() => artifactStorageKey("../evil", "raw", SHA)).toThrow();
    expect(() => artifactStorageKey("ok", "raw", "nothex")).toThrow();
  });

  for (const [name, make] of [
    ["in-memory", () => new InMemoryArtifactStorage()],
    ["local-dir", () => new LocalDirArtifactStorage(dir)],
  ] as const) {
    it(`${name}: immutable put — identical content is idempotent, different content refuses`, async () => {
      const storage = make();
      const key = artifactStorageKey("src-a", "raw", SHA);
      await storage.put(key, Buffer.from("content"), "application/json");
      await storage.put(key, Buffer.from("content"), "application/json"); // idempotent
      await expect(
        storage.put(key, Buffer.from("DIFFERENT"), "application/json"),
      ).rejects.toBeInstanceOf(ArtifactImmutabilityError);
      expect((await storage.get(key))?.toString()).toBe("content");
    });
  }

  it("local-dir rejects keys outside the grammar (no traversal surface)", async () => {
    const storage = new LocalDirArtifactStorage(dir);
    await expect(storage.put("../../etc/passwd", Buffer.from("x"), "text/plain")).rejects.toThrow(
      /invalid artifact storage key/,
    );
    await expect(storage.get("curriculum-sync/a/raw/zz.json")).rejects.toThrow(
      /invalid artifact storage key/,
    );
  });

  it("get returns null for absent keys", async () => {
    const storage = new InMemoryArtifactStorage();
    expect(await storage.get(artifactStorageKey("src-a", "diff", SHA))).toBeNull();
  });
});
