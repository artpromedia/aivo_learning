/**
 * PR3-P1-08 — durable, legally scoped DSAR export artifacts, end to end
 * through the real routes (in-memory stores, local-fs storage under a temp
 * dir, empty subscriber set → a valid empty-scope bundle):
 *
 *   fulfill(access)  → artifact row `ready` with checksum + private storage
 *   export-link      → expiring ONE-TIME download URL (token hash stored)
 *   download         → bytes once (checksum-verified), then 410; expired 403;
 *                       wrong token 403
 *   fulfill(erasure) → prior artifacts purged (`erased`), download rejected
 *
 * GL-F02: the stub below answers as every declared data owner with a REAL
 * versioned receipt (subject/tenant/job echoed). That is now load-bearing —
 * a bare `{ok, counts}` reply, or a reply from only some owners, is judged
 * an incomplete fan-out and the request stays unfulfilled.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../server.js";
import { clearDsarStoreForTest } from "../services/dsar-store.js";
import { clearExportArtifactStoreForTest, exportArtifactStore } from "../services/export-artifact-store.js";
import { GOVERNANCE_OWNERS } from "../orchestrator/subscribers.js";

/**
 * Pin every declared owner to a distinct host so the stub can tell them
 * apart. Two owners share a dev-default port in this repo (learning-svc and
 * assessment-svc both fall back to 3012), which is exactly the ambiguity
 * production avoids by setting the URLs explicitly.
 */
function pinOwnerUrls(): void {
  for (const owner of GOVERNANCE_OWNERS) {
    process.env[owner.envVar] = `http://${owner.name}.test`;
  }
}

/** Resolve which declared owner a fan-out URL belongs to. */
function ownerForUrl(url: string): string | null {
  for (const owner of GOVERNANCE_OWNERS) {
    if (url.includes(`${owner.name}.test`)) return owner.name;
  }
  return null;
}

/** The versioned receipt shape registerGovernanceSubscriber now returns. */
function receiptFor(
  service: string,
  operation: "erase" | "export",
  requestBody: Record<string, unknown>,
  extra: Record<string, unknown>,
): Record<string, unknown> {
  return {
    receiptVersion: 1,
    service,
    operation,
    ok: true,
    subjectId: requestBody.subjectId,
    subjectType: requestBody.subjectType ?? "learner",
    tenantId: requestBody.tenantId ?? null,
    dsarId: requestBody.dsarId ?? null,
    completedAt: new Date().toISOString(),
    ...extra,
  };
}

const TENANT = "11111111-1111-4111-8111-111111111111";
const SUBJECT = "22222222-2222-4222-8222-222222222222";
const hdr = { "x-actor-id": "op-1", "x-actor-role": "platform_admin", "x-tenant-id": TENANT };
// Round 10: erasure fulfillment requires a VERIFIED data:erase step-up grant
// for every operator (platform admins included). The stubbed verify-internal
// below accepts exactly this token for exactly that scope.
const GOOD_ERASE_GRANT = "stepup-good-data-erase";
const erasureHdr = { ...hdr, "x-step-up-token": GOOD_ERASE_GRANT };

let app: FastifyInstance;
let tmpDir: string;

beforeAll(async () => {
  pinOwnerUrls();
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "dsar-exports-"));
  process.env.DGOV_EXPORT_LOCAL_DIR = tmpDir;
  delete process.env.DGOV_EXPORT_S3_BUCKET;
  // Stub the governance fan-out targets: every subscriber confirms with a
  // small structured payload, so exports carry real per-service files and
  // erasures reach allConfirmed.
  vi.stubGlobal("fetch", (async (url: any, init?: any) => {
    const u = String(url);
    // identity-svc verify-internal stand-in: valid ONLY for the known-good
    // grant presented for the data:erase scope — anything else is refused,
    // which is what proves the route now performs a real verification
    // instead of the old header-presence check.
    if (u.includes("/api/auth/step-up/verify-internal")) {
      const body = JSON.parse(String(init?.body ?? "{}")) as { token?: string; scope?: string };
      const valid = body.token === GOOD_ERASE_GRANT && body.scope === "data:erase";
      return new Response(JSON.stringify({ valid }), {
        status: valid ? 200 : 401,
        headers: { "content-type": "application/json" },
      });
    }
    const owner = ownerForUrl(u);
    const reqBody = (() => {
      try {
        return JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
      } catch {
        return {} as Record<string, unknown>;
      }
    })();
    // ai-svc answers on its own override paths, not /__governance/*.
    const isExport = u.includes("/__governance/export") || u.includes("/transcripts/export");
    const isErase = u.includes("/__governance/erase") || u.includes("/transcripts/delete");
    if (owner && isExport) {
      return new Response(
        JSON.stringify(
          receiptFor(owner, "export", reqBody, {
            counts: { records: 2 },
            bundle: { records: [{ id: 1 }, { id: 2 }] },
          }),
        ),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    if (owner && isErase) {
      return new Response(
        JSON.stringify(
          receiptFor(owner, "erase", reqBody, {
            counts: { erased: 2 },
            anonymizedCounts: {},
          }),
        ),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    return new Response(JSON.stringify({}), { status: 200, headers: { "content-type": "application/json" } });
  }) as any);
  app = await buildApp({ db: null });
  await app.ready();
});
afterAll(async () => {
  vi.unstubAllGlobals();
  await app.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});
beforeEach(() => {
  clearDsarStoreForTest();
  clearExportArtifactStoreForTest();
});

async function fulfilledAccessDsar(): Promise<{ dsarId: string; jobId: string; checksum: string }> {
  const intake = await app.inject({
    method: "POST",
    url: "/dsar",
    headers: hdr,
    payload: { type: "access", regulations: ["ferpa"], subjectId: SUBJECT, subjectType: "learner", tenantId: TENANT },
  });
  expect(intake.statusCode).toBeLessThan(300);
  const dsarId = (intake.json() as { id: string }).id;
  for (const step of ["verify-identity", "assign", "approve"]) {
    const res = await app.inject({ method: "POST", url: `/dsar/${dsarId}/${step}`, headers: hdr, payload: {} });
    expect(res.statusCode).toBeLessThan(300);
  }
  const fulfill = await app.inject({ method: "POST", url: `/dsar/${dsarId}/fulfill`, headers: hdr, payload: {} });
  expect(fulfill.statusCode).toBeLessThan(300);
  const body = fulfill.json() as { artifact: { jobId: string; checksum: string } };
  return { dsarId, jobId: body.artifact.jobId, checksum: body.artifact.checksum };
}

describe("durable DSAR export artifacts", () => {
  it("fulfill builds a ready artifact with checksum, manifest and private storage", async () => {
    const { dsarId, jobId, checksum } = await fulfilledAccessDsar();
    const artifact = await exportArtifactStore.getById(jobId);
    expect(artifact?.status).toBe("ready");
    expect(artifact?.checksum).toBe(checksum);
    expect(artifact?.storageRef).toBeTruthy();
    expect(artifact?.storageRef!.startsWith(fs.realpathSync(tmpDir)) || artifact?.storageRef!.startsWith(tmpDir)).toBe(true);
    // The stored body round-trips + matches the recorded checksum.
    const bytes = fs.readFileSync(artifact!.storageRef!);
    expect(createHash("sha256").update(bytes).digest("hex")).toBe(checksum);
    const parsed = JSON.parse(bytes.toString()) as { manifest: { regulation: string; dsarId: string } };
    expect(parsed.manifest.regulation).toBe("FERPA");
    expect(parsed.manifest.dsarId).toBe(dsarId);
    // Metadata surface reports the artifact (no rebuild-on-GET).
    const meta = await app.inject({ method: "GET", url: `/dsar/${dsarId}/export`, headers: hdr });
    expect(meta.json().jobId).toBe(jobId);
  });

  it("export-link mints a single-use expiring URL; download works exactly once", async () => {
    const { dsarId, checksum } = await fulfilledAccessDsar();
    const link = await app.inject({ method: "POST", url: `/dsar/${dsarId}/export-link`, headers: hdr, payload: {} });
    expect(link.statusCode).toBe(200);
    const { downloadUrl, expiresAt } = link.json() as { downloadUrl: string; expiresAt: string };
    expect(new Date(expiresAt).getTime()).toBeGreaterThan(Date.now());

    const dl = await app.inject({ method: "GET", url: downloadUrl });
    expect(dl.statusCode).toBe(200);
    expect(dl.headers["content-disposition"]).toContain("attachment");
    expect(createHash("sha256").update(dl.rawPayload).digest("hex")).toBe(checksum);

    // Single-use: the same link is dead afterwards.
    const again = await app.inject({ method: "GET", url: downloadUrl });
    expect(again.statusCode).toBe(410);
  });

  it("wrong token and expired links are refused", async () => {
    const { dsarId } = await fulfilledAccessDsar();
    const link = await app.inject({ method: "POST", url: `/dsar/${dsarId}/export-link`, headers: hdr, payload: {} });
    const { downloadUrl, jobId } = link.json() as { downloadUrl: string; jobId: string };

    const bad = await app.inject({ method: "GET", url: downloadUrl.replace(/token=[0-9a-f]+/, `token=${"0".repeat(64)}`) });
    expect(bad.statusCode).toBe(403);

    await exportArtifactStore.update(jobId, { downloadExpiresAt: new Date(Date.now() - 1000) });
    const expired = await app.inject({ method: "GET", url: downloadUrl });
    expect(expired.statusCode).toBe(403);
  });

  it("erasure purges the subject's artifacts — no bundle outlives the right-to-erasure", async () => {
    const { jobId } = await fulfilledAccessDsar();
    const before = await exportArtifactStore.getById(jobId);
    const storedPath = before!.storageRef!;
    expect(fs.existsSync(storedPath)).toBe(true);

    // Second DSAR: erasure for the same subject.
    const intake = await app.inject({
      method: "POST",
      url: "/dsar",
      headers: hdr,
      payload: { type: "erasure", subjectId: SUBJECT, subjectType: "learner", tenantId: TENANT },
    });
    const erasureId = (intake.json() as { id: string }).id;
    for (const step of ["verify-identity", "assign", "approve"]) {
      await app.inject({ method: "POST", url: `/dsar/${erasureId}/${step}`, headers: hdr, payload: {} });
    }
    const fulfill = await app.inject({ method: "POST", url: `/dsar/${erasureId}/fulfill`, headers: erasureHdr, payload: {} });
    expect(fulfill.statusCode).toBeLessThan(300);

    const after = await exportArtifactStore.getById(jobId);
    expect(after?.status).toBe("erased");
    expect(after?.storageRef).toBeNull();
    expect(fs.existsSync(storedPath)).toBe(false);

    const dl = await app.inject({ method: "GET", url: `/exports/download?job=${jobId}&token=${"0".repeat(64)}` });
    expect([403, 410]).toContain(dl.statusCode);
  });
  it("keeps the DSAR unfulfilled when an artifact deletion cannot be verified", async () => {
    const { jobId } = await fulfilledAccessDsar();
    const undeletableDir = fs.mkdtempSync(path.join(tmpDir, "undeletable-"));
    await exportArtifactStore.update(jobId, { storageRef: undeletableDir });

    const intake = await app.inject({
      method: "POST",
      url: "/dsar",
      headers: hdr,
      payload: { type: "erasure", subjectId: SUBJECT, subjectType: "learner", tenantId: TENANT },
    });
    const erasureId = (intake.json() as { id: string }).id;
    for (const step of ["verify-identity", "assign", "approve"]) {
      const response = await app.inject({
        method: "POST",
        url: `/dsar/${erasureId}/${step}`,
        headers: hdr,
        payload: {},
      });
      expect(response.statusCode).toBeLessThan(300);
    }

    const fulfill = await app.inject({
      method: "POST",
      url: `/dsar/${erasureId}/fulfill`,
      headers: erasureHdr,
      payload: {},
    });
    expect(fulfill.statusCode).toBe(502);
    expect(fulfill.json().failedArtifactIds).toContain(jobId);

    const artifact = await exportArtifactStore.getById(jobId);
    expect(artifact?.status).toBe("ready");
    expect(artifact?.storageRef).toBe(undeletableDir);

    const request = await app.inject({
      method: "GET",
      url: `/dsar/${erasureId}`,
      headers: hdr,
    });
    expect(request.json().request.status).toBe("fulfilling");
    fs.rmSync(undeletableDir, { recursive: true, force: true });
  });

  it("erasure fulfillment REFUSES a platform admin without a step-up grant — no operator exemption (round 10)", async () => {
    const intake = await app.inject({
      method: "POST",
      url: "/dsar",
      headers: hdr,
      payload: { type: "erasure", subjectId: SUBJECT, subjectType: "learner", tenantId: TENANT },
    });
    const erasureId = (intake.json() as { id: string }).id;
    for (const step of ["verify-identity", "assign", "approve"]) {
      await app.inject({ method: "POST", url: `/dsar/${erasureId}/${step}`, headers: hdr, payload: {} });
    }
    // hdr is a PLATFORM admin and presents no x-step-up-token: the old gate
    // exempted this caller entirely; the fresh-proof requirement is absolute.
    const fulfill = await app.inject({ method: "POST", url: `/dsar/${erasureId}/fulfill`, headers: hdr, payload: {} });
    expect(fulfill.statusCode).toBe(403);
    expect(fulfill.json().code).toBe("STEP_UP_REQUIRED");
  });

  it("erasure fulfillment REFUSES a present-but-unverified token — presence is not proof (round 10)", async () => {
    const intake = await app.inject({
      method: "POST",
      url: "/dsar",
      headers: hdr,
      payload: { type: "erasure", subjectId: SUBJECT, subjectType: "learner", tenantId: TENANT },
    });
    const erasureId = (intake.json() as { id: string }).id;
    for (const step of ["verify-identity", "assign", "approve"]) {
      await app.inject({ method: "POST", url: `/dsar/${erasureId}/${step}`, headers: hdr, payload: {} });
    }
    // Any non-empty header satisfied the old presence check; verify-internal
    // (stubbed above) refuses everything but the known-good grant.
    const fulfill = await app.inject({
      method: "POST",
      url: `/dsar/${erasureId}/fulfill`,
      headers: { ...hdr, "x-step-up-token": "some-arbitrary-string" },
      payload: {},
    });
    expect(fulfill.statusCode).toBe(403);
    expect(fulfill.json().code).toBe("STEP_UP_REQUIRED");
  });
});
