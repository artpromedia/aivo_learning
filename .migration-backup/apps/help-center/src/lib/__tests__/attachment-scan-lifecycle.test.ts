import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { promises as fs } from "node:fs";
import net from "node:net";
import path from "node:path";
import os from "node:os";
import type { NextRequest } from "next/server";

/**
 * WS8 scan/download/retention hardening tests, against the file backend
 * (HELP_DATA_DIR isolated per test) and a REAL mock clamd TCP socket:
 *
 *   · scanner unavailable (unreachable / timeout) in required mode → the
 *     upload is stored QUARANTINED as pending_scan and downloads 404
 *   · infected verdict at upload → 422 and nothing is ever stored
 *   · maintenance retry: pending_scan → clean; pending_scan → infected with
 *     the stored object destroyed; scan_failed after the attempt cap
 *   · downloads serve scanStatus "clean" ONLY (pending/failed/legacy match
 *     the infected non-disclosing 404)
 *   · HELP_ATTACH_READ_TOKEN grants downloads; INTERNAL_SERVICE_TOKEN no
 *     longer does (and is never a fallback)
 *   · claimed attachments carry the 90-day retention expiry and the sweep
 *     deletes them (object + row) once past it
 */

let dir: string;
const servers: net.Server[] = [];
let ipCounter = 0;

const ENV_KEYS = [
  "DATABASE_URL", "HELP_ATTACH_S3_BUCKET", "CLAMAV_HOST", "CLAMAV_PORT", "CLAMAV_TIMEOUT_MS",
  "HELP_ATTACH_AV_REQUIRED", "HELP_ATTACH_READ_TOKEN", "INTERNAL_SERVICE_TOKEN", "AUDIT_SVC_URL",
] as const;
const saved: Record<string, string | undefined> = {};

beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), "hc-scan-"));
  for (const k of ENV_KEYS) {
    saved[k] = process.env[k];
    delete process.env[k];
  }
  process.env.HELP_DATA_DIR = dir;
});

afterEach(async () => {
  await Promise.all(servers.splice(0).map((s) => new Promise<void>((r) => s.close(() => r()))));
  for (const k of ENV_KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
  await fs.rm(dir, { recursive: true, force: true });
});

const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from("deterministic-test-image-bytes-0123456789"),
]);

/** Mock clamd: "ok" | "found" answer INSTREAM; "silent" never answers (timeout). */
async function startClamd(mode: "ok" | "found" | "silent"): Promise<number> {
  const server = net.createServer((socket) => {
    socket.on("error", () => {});
    if (mode === "silent") {
      socket.on("data", () => {});
      return;
    }
    let answered = false;
    socket.on("data", () => {
      if (answered) return;
      answered = true;
      socket.write(mode === "ok" ? "stream: OK\0" : "stream: Eicar-Test-Signature FOUND\0");
    });
  });
  servers.push(server);
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  return (server.address() as net.AddressInfo).port;
}

function pointScannerAt(port: number): void {
  process.env.CLAMAV_HOST = "127.0.0.1";
  process.env.CLAMAV_PORT = String(port);
  process.env.CLAMAV_TIMEOUT_MS = "300";
}

function pointScannerAtClosedPort(): void {
  // Port 1 on loopback: nothing listens → immediate ECONNREFUSED.
  process.env.CLAMAV_HOST = "127.0.0.1";
  process.env.CLAMAV_PORT = "1";
  process.env.CLAMAV_TIMEOUT_MS = "300";
}

async function upload(name = "shot.png", body: Buffer = PNG) {
  const { createAttachment } = await import("../attachments/service");
  return createAttachment({ name, contentType: "image/png", body });
}

async function uploadOk(name = "shot.png", body: Buffer = PNG) {
  const res = await upload(name, body);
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

async function claim(attachmentIds: string[], uuid = "11111111-2222-3333-4444-555555555555") {
  const { createSupportRequest } = await import("../support");
  const result = await createSupportRequest(input, { uuid, now: new Date().toISOString(), attachmentIds });
  if (!result.ok) throw new Error(`claim failed: ${JSON.stringify(result)}`);
  return result;
}

async function download(id: string, headers: Record<string, string> = {}) {
  const { GET } = await import("@/app/api/support/attachments/[id]/download/route");
  const req = new Request(`http://localhost/api/support/attachments/${id}/download`, {
    headers: { "x-forwarded-for": `203.0.113.${(ipCounter++ % 200) + 1}`, ...headers },
  }) as unknown as NextRequest;
  return GET(req, { params: Promise.resolve({ id }) });
}

describe("quarantine on missing scanner verdict", () => {
  it("stores pending_scan when no scanner is configured and blocks download", async () => {
    const rec = await uploadOk();
    expect(rec.scanStatus).toBe("pending_scan");
    expect(rec.scanAttempts).toBe(0); // nothing to attempt against
    await claim([rec.id]);
    process.env.HELP_ATTACH_READ_TOKEN = "attach-token";
    const res = await download(rec.id, { authorization: "Bearer attach-token" });
    expect(res.status).toBe(404); // non-disclosing — same as infected
  });

  it("required mode + unreachable scanner → pending_scan quarantine, download 404", async () => {
    process.env.HELP_ATTACH_AV_REQUIRED = "true";
    pointScannerAtClosedPort();
    const rec = await uploadOk();
    expect(rec.scanStatus).toBe("pending_scan");
    expect(rec.scanAttempts).toBe(1); // the upload-time try counted
    await claim([rec.id]);
    process.env.HELP_ATTACH_READ_TOKEN = "attach-token";
    const res = await download(rec.id, { authorization: "Bearer attach-token" });
    expect(res.status).toBe(404);
    // The BYTES are durably stored (quarantine, not loss) — just unreachable.
    const { readAttachmentObject } = await import("../attachments/storage");
    expect((await readAttachmentObject(rec.storageKey)).equals(PNG)).toBe(true);
  });

  it("required mode + scanner timeout → the same pending_scan quarantine", async () => {
    process.env.HELP_ATTACH_AV_REQUIRED = "true";
    pointScannerAt(await startClamd("silent"));
    const rec = await uploadOk();
    expect(rec.scanStatus).toBe("pending_scan");
    process.env.HELP_ATTACH_READ_TOKEN = "attach-token";
    await claim([rec.id]);
    expect((await download(rec.id, { authorization: "Bearer attach-token" })).status).toBe(404);
  });

  it("legacy 'unscanned' rows read as pending_scan", async () => {
    const rec = await uploadOk();
    const metaPath = path.join(dir, "attachment-meta", `${rec.id}.json`);
    const raw = JSON.parse(await fs.readFile(metaPath, "utf8"));
    raw.scanStatus = "unscanned"; // simulate a pre-WS8 row
    await fs.writeFile(metaPath, JSON.stringify(raw));
    const { getAttachment } = await import("../attachments/service");
    expect((await getAttachment(rec.id))?.scanStatus).toBe("pending_scan");
  });
});

describe("infected at upload", () => {
  it("rejects 422 and never stores bytes or a row", async () => {
    process.env.HELP_ATTACH_AV_REQUIRED = "true";
    pointScannerAt(await startClamd("found"));
    const res = await upload();
    expect(res).toMatchObject({ ok: false, status: 422, infected: true });
    // Nothing durable exists: no metadata rows, no stored objects.
    await expect(fs.readdir(path.join(dir, "attachment-meta"))).rejects.toThrow();
    await expect(fs.readdir(path.join(dir, "attachments"))).rejects.toThrow();
  });
});

describe("maintenance retry of quarantined rows", () => {
  it("pending_scan → clean once the scanner recovers, and the bytes become downloadable", async () => {
    pointScannerAtClosedPort();
    const rec = await uploadOk();
    expect(rec.scanStatus).toBe("pending_scan");
    await claim([rec.id]);

    pointScannerAt(await startClamd("ok"));
    const { retryPendingScans, getAttachment } = await import("../attachments/service");
    const report = await retryPendingScans(new Date(Date.now() + 2 * 60_000)); // clear the retry throttle
    expect(report.clean).toBe(1);
    const after = await getAttachment(rec.id);
    expect(after?.scanStatus).toBe("clean");
    expect(after?.scanAttempts).toBe(2);

    process.env.HELP_ATTACH_READ_TOKEN = "attach-token";
    const res = await download(rec.id, { authorization: "Bearer attach-token" });
    expect(res.status).toBe(200);
    expect(Buffer.from(await res.arrayBuffer()).equals(PNG)).toBe(true);
  });

  it("pending_scan → infected destroys the stored object and keeps downloads at 404", async () => {
    pointScannerAtClosedPort();
    const rec = await uploadOk();
    await claim([rec.id]);

    pointScannerAt(await startClamd("found"));
    const { retryPendingScans, getAttachment } = await import("../attachments/service");
    const { readAttachmentObject } = await import("../attachments/storage");
    const report = await retryPendingScans(new Date(Date.now() + 2 * 60_000));
    expect(report.infected).toBe(1);
    expect((await getAttachment(rec.id))?.scanStatus).toBe("infected");
    await expect(readAttachmentObject(rec.storageKey)).rejects.toThrow(); // object gone
    process.env.HELP_ATTACH_READ_TOKEN = "attach-token";
    expect((await download(rec.id, { authorization: "Bearer attach-token" })).status).toBe(404);
  });

  it("parks as scan_failed after the attempt cap and stays non-downloadable", async () => {
    pointScannerAtClosedPort();
    const rec = await uploadOk(); // attempt 1 (upload)
    await claim([rec.id]);
    const { retryPendingScans, getAttachment, MAX_SCAN_ATTEMPTS } = await import("../attachments/service");
    let status = "";
    for (let i = 1; i <= MAX_SCAN_ATTEMPTS - 1; i++) {
      await retryPendingScans(new Date(Date.now() + (i + 1) * 2 * 60_000));
      status = (await getAttachment(rec.id))!.scanStatus;
      if (i < MAX_SCAN_ATTEMPTS - 1) expect(status).toBe("pending_scan");
    }
    expect(status).toBe("scan_failed");
    expect((await getAttachment(rec.id))?.scanAttempts).toBe(MAX_SCAN_ATTEMPTS);
    process.env.HELP_ATTACH_READ_TOKEN = "attach-token";
    expect((await download(rec.id, { authorization: "Bearer attach-token" })).status).toBe(404);
  });

  it("does not retry when no scanner is configured (dev rows stay honestly pending)", async () => {
    const rec = await uploadOk();
    const { retryPendingScans, getAttachment } = await import("../attachments/service");
    const report = await retryPendingScans(new Date(Date.now() + 2 * 60_000));
    expect(report.retried).toBe(0);
    expect((await getAttachment(rec.id))?.scanStatus).toBe("pending_scan");
  });
});

describe("downloads are clean-only with scoped authorization", () => {
  async function cleanClaimedAttachment() {
    pointScannerAt(await startClamd("ok"));
    const rec = await uploadOk();
    expect(rec.scanStatus).toBe("clean");
    await claim([rec.id]);
    return rec;
  }

  it("serves clean bytes to the scoped token", async () => {
    const rec = await cleanClaimedAttachment();
    process.env.HELP_ATTACH_READ_TOKEN = "attach-token";
    const res = await download(rec.id, { authorization: "Bearer attach-token" });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-disposition")).toContain("attachment");
  });

  it("INTERNAL_SERVICE_TOKEN no longer grants — even when the scoped token is unset", async () => {
    const rec = await cleanClaimedAttachment();
    process.env.INTERNAL_SERVICE_TOKEN = "broad-platform-token";
    // No HELP_ATTACH_READ_TOKEN configured → no token grant exists at all.
    expect((await download(rec.id, { authorization: "Bearer broad-platform-token" })).status).toBe(403);
    // And the broad token is NOT accepted as a fallback when the scoped one exists.
    process.env.HELP_ATTACH_READ_TOKEN = "attach-token";
    expect((await download(rec.id, { authorization: "Bearer broad-platform-token" })).status).toBe(403);
  });

  it("rejects a wrong scoped token and requires the exact value", async () => {
    const rec = await cleanClaimedAttachment();
    process.env.HELP_ATTACH_READ_TOKEN = "attach-token";
    expect((await download(rec.id, { authorization: "Bearer attach-tokeX" })).status).toBe(403);
    expect((await download(rec.id, { authorization: "Bearer attach-token-longer" })).status).toBe(403);
    expect((await download(rec.id)).status).toBe(403);
  });

  it("unassociated uploads are never downloadable even when clean", async () => {
    pointScannerAt(await startClamd("ok"));
    const rec = await uploadOk();
    process.env.HELP_ATTACH_READ_TOKEN = "attach-token";
    expect((await download(rec.id, { authorization: "Bearer attach-token" })).status).toBe(404);
  });
});

describe("maintenance endpoint", () => {
  async function callMaintenance(headers: Record<string, string> = {}) {
    const { POST } = await import("@/app/api/support/attachments/maintenance/route");
    const req = new Request("http://localhost/api/support/attachments/maintenance", {
      method: "POST",
      headers,
    }) as unknown as NextRequest;
    return POST(req);
  }

  it("requires the scoped token (401 without; disabled entirely when unset)", async () => {
    expect((await callMaintenance()).status).toBe(401);
    expect((await callMaintenance({ authorization: "Bearer anything" })).status).toBe(401);
    process.env.INTERNAL_SERVICE_TOKEN = "broad-platform-token";
    expect((await callMaintenance({ authorization: "Bearer broad-platform-token" })).status).toBe(401);
  });

  it("runs the sweep + retry and reports counts", async () => {
    process.env.HELP_ATTACH_READ_TOKEN = "attach-token";
    const res = await callMaintenance({ authorization: "Bearer attach-token" });
    expect(res.status).toBe(200);
    const json = (await res.json()) as Record<string, unknown>;
    expect(json.ok).toBe(true);
    expect(json).toHaveProperty("swept");
    expect(json).toHaveProperty("retried");
  });
});

describe("retention tied to lifecycle", () => {
  it("claimed attachments expire 90 days after claim and the sweep deletes object + row", async () => {
    pointScannerAt(await startClamd("ok"));
    const rec = await uploadOk();
    await claim([rec.id]);
    const { sweepExpiredAttachments, getAttachment } = await import("../attachments/service");
    const { readAttachmentObject } = await import("../attachments/storage");

    // Claimed rows survive the orphan horizon (24h) — retention is 90 days.
    expect(await sweepExpiredAttachments(new Date(Date.now() + 25 * 60 * 60 * 1000))).toBe(0);
    const claimed = await getAttachment(rec.id);
    expect(claimed?.requestId).toBeTruthy();
    expect(claimed?.expiresAt).toBeTruthy();

    // Past 90 days the ASSOCIATED attachment is deleted: object first, then row.
    const past = new Date(Date.now() + 91 * 24 * 60 * 60 * 1000);
    expect(await sweepExpiredAttachments(past)).toBe(1);
    expect(await getAttachment(rec.id)).toBeUndefined();
    await expect(readAttachmentObject(rec.storageKey)).rejects.toThrow();
  });
});
