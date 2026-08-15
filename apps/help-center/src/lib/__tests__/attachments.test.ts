import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { promises as fs } from "node:fs";
import path from "node:path";
import os from "node:os";
import { createHash } from "node:crypto";

/**
 * Attachment lifecycle integration tests (Finding B) against the local
 * storage backend (HELP_DATA_DIR isolated per run; the S3 branch shares the
 * same code path shape and is covered by the adapter's key/put contract):
 *
 *   · upload → stored bytes match the input BYTE FOR BYTE (sha256 verified)
 *   · association claims uploads transactionally with a request; claimed ids
 *     can't be claimed twice and removal is blocked after claim
 *   · submit fails HONESTLY when an id is not associable (no silent drop)
 *   · orphan sweep deletes expired unassociated uploads + their objects
 *   · confirmation reads return the persisted attachment list
 */

let dir: string;

beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), "hc-attach-"));
  process.env.HELP_DATA_DIR = dir;
  delete process.env.DATABASE_URL; // exercise the file backend deterministically
  delete process.env.HELP_ATTACH_S3_BUCKET;
  delete process.env.CLAMAV_HOST;
});

afterEach(async () => {
  await fs.rm(dir, { recursive: true, force: true });
});

const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from("deterministic-test-image-bytes-0123456789"),
]);

async function upload(name = "shot.png", body: Buffer = PNG) {
  const { createAttachment } = await import("../attachments/service");
  const res = await createAttachment({ name, contentType: "image/png", body });
  if (!res.ok) throw new Error(`upload failed: ${JSON.stringify(res)}`);
  return res.record;
}

const input = {
  name: "Jordan Lee",
  email: "jordan@example.com",
  role: "parent" as const,
  topic: "getting-started" as const,
  subject: "Help adding a learner",
  description: "I can't find where to add my second child.",
  consent: true as const,
};

describe("attachment storage round-trip", () => {
  it("stores and returns the exact same bytes, checksummed", async () => {
    const { readAttachmentObject } = await import("../attachments/storage");
    const rec = await upload();
    expect(rec.sha256).toBe(createHash("sha256").update(PNG).digest("hex"));
    const back = await readAttachmentObject(rec.storageKey);
    expect(back.equals(PNG)).toBe(true);
    expect(createHash("sha256").update(back).digest("hex")).toBe(rec.sha256);
  });

  it("records honest quarantine status when no scanner is configured", async () => {
    const rec = await upload();
    // WS8: never "unscanned" — no verdict means pending_scan (quarantined,
    // not downloadable until a rescan says clean).
    expect(rec.scanStatus).toBe("pending_scan");
  });

  it("generates safe non-user-controlled keys", async () => {
    const { isValidAttachmentKey } = await import("../attachments/storage");
    const rec = await upload("../../../etc/passwd.png");
    expect(isValidAttachmentKey(rec.storageKey)).toBe(true);
    expect(rec.storageKey).not.toContain("..");
    expect(rec.storageKey).not.toContain("passwd");
  });
});

describe("submit claims attachments transactionally", () => {
  it("associates uploads with the request and confirmation reads them back", async () => {
    const { createSupportRequest, getRequestForConfirmation } = await import("../support");
    const a = await upload("one.png");
    const b = await upload("two.png");
    const result = await createSupportRequest(input, {
      uuid: "11111111-2222-3333-4444-555555555555",
      now: new Date().toISOString(),
      attachmentIds: [a.id, b.id],
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.attachments.map((x) => x.name).sort()).toEqual(["one.png", "two.png"]);

    // Durable truth on a FRESH read — this is what the success page renders.
    const rec = await getRequestForConfirmation(result.requestId);
    expect(rec?.attachments?.length).toBe(2);
    expect(rec?.attachments?.every((x) => x.scanStatus === "pending_scan")).toBe(true);
  });

  it("fails the WHOLE submit when an id is not associable — never silently drops a file", async () => {
    const { createSupportRequest } = await import("../support");
    const a = await upload();
    const first = await createSupportRequest(input, {
      uuid: "11111111-2222-3333-4444-555555555555",
      now: new Date().toISOString(),
      attachmentIds: [a.id],
    });
    expect(first.ok).toBe(true);

    // Same id again on a DIFFERENT request → already claimed → honest failure.
    const second = await createSupportRequest(
      { ...input, subject: "Another subject", description: "Different description entirely." },
      { uuid: "66666666-7777-8888-9999-000000000000", now: new Date().toISOString(), attachmentIds: [a.id] },
    );
    expect(second).toEqual({ ok: false, reason: "attachments_not_associable" });
  });

  it("blocks removing an attachment once claimed", async () => {
    const { createSupportRequest } = await import("../support");
    const { deleteUnassociatedAttachment, getAttachment } = await import("../attachments/service");
    const a = await upload();
    await createSupportRequest(input, {
      uuid: "11111111-2222-3333-4444-555555555555",
      now: new Date().toISOString(),
      attachmentIds: [a.id],
    });
    expect(await deleteUnassociatedAttachment(a.id)).toBe(false);
    expect(await getAttachment(a.id)).toBeTruthy();
  });

  it("duplicate submissions stay idempotent and report the original's attachments", async () => {
    const { createSupportRequest } = await import("../support");
    const a = await upload();
    const now = new Date().toISOString();
    const first = await createSupportRequest(input, { uuid: "11111111-2222-3333-4444-555555555555", now, attachmentIds: [a.id] });
    const dup = await createSupportRequest(input, { uuid: "99999999-8888-7777-6666-555555555555", now, attachmentIds: [] });
    expect(dup.ok && first.ok && dup.requestId === first.requestId && dup.duplicate).toBe(true);
    if (dup.ok) expect(dup.attachments.length).toBe(1);
  });
});

describe("orphan lifecycle", () => {
  it("sweeps expired unassociated uploads and deletes their bytes", async () => {
    const { sweepExpiredAttachments, getAttachment } = await import("../attachments/service");
    const { readAttachmentObject } = await import("../attachments/storage");
    const rec = await upload();
    // Not yet expired → survives the sweep.
    expect(await sweepExpiredAttachments()).toBe(0);
    // A sweep dated after the TTL removes row AND object.
    const afterTtl = new Date(Date.now() + 25 * 60 * 60 * 1000);
    expect(await sweepExpiredAttachments(afterTtl)).toBe(1);
    expect(await getAttachment(rec.id)).toBeUndefined();
    await expect(readAttachmentObject(rec.storageKey)).rejects.toThrow();
  });

  it("Remove deletes an unassociated upload's row and bytes immediately", async () => {
    const { deleteUnassociatedAttachment, getAttachment } = await import("../attachments/service");
    const { readAttachmentObject } = await import("../attachments/storage");
    const rec = await upload();
    expect(await deleteUnassociatedAttachment(rec.id)).toBe(true);
    expect(await getAttachment(rec.id)).toBeUndefined();
    await expect(readAttachmentObject(rec.storageKey)).rejects.toThrow();
  });
});
