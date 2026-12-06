import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { embeddedC2paManifestDigest, signGeneratedRendition } from "../src/c2pa.js";

let work: string;
const c2paUuid = Buffer.from("d8fec3d61b0e483c92975828877ec481", "hex");

function box(type: string, body: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(head.length + body.length);
  head.write(type, 4, "ascii");
  return Buffer.concat([head, body]);
}

function manifestBox(manifest: Buffer): Buffer {
  return box("uuid", Buffer.concat([c2paUuid, Buffer.alloc(4), Buffer.from("manifest\0"), Buffer.alloc(8), manifest]));
}

beforeAll(async () => { work = await mkdtemp(join(tmpdir(), "aivo-test-c2pa-")); });
afterAll(async () => { await rm(work, { recursive: true, force: true }); });

describe("CC12 C2PA rendition manifest digest", () => {
  it("hashes the exact manifest store bytes, excluding the enclosing MP4 box", async () => {
    const path = join(work, "binary-manifest.mp4");
    const store = box("jumb", Buffer.from("test manifest bytes"));
    await writeFile(path, Buffer.concat([box("ftyp", Buffer.from("isom")), manifestBox(store), box("mdat", Buffer.from("video"))]));
    const digest = `sha256:${createHash("sha256").update(store).digest("hex")}`;
    expect(await embeddedC2paManifestDigest(path)).toBe(digest);
  });

  it("refuses a missing or ambiguous embedded manifest", async () => {
    const missing = join(work, "unsigned.mp4");
    await writeFile(missing, box("mdat", Buffer.from("video")));
    await expect(embeddedC2paManifestDigest(missing)).rejects.toThrow("missing unique embedded C2PA manifest");
    const ambiguous = join(work, "duplicate.mp4");
    const data = manifestBox(box("jumb", Buffer.from("test manifest bytes")));
    await writeFile(ambiguous, Buffer.concat([data, data]));
    await expect(embeddedC2paManifestDigest(ambiguous)).rejects.toThrow("invalid C2PA manifest size or count");
  });

  it("leaves input bytes intact when signing credentials are unconfigured", async () => {
    const path = join(work, "not-replaced.mp4");
    const bytes = box("mdat", Buffer.from("video"));
    await writeFile(path, bytes);
    await expect(signGeneratedRendition(path, {
      certificatePath: join(work, "missing-certificate.pem"),
      privateKeyPath: join(work, "missing-key.pem"),
      trustAnchorsPath: join(work, "missing-anchors.pem"),
    })).rejects.toThrow("c2pa_signing_unconfigured");
    expect(await readFile(path)).toEqual(bytes);
  });
});
