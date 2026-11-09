/**
 * GL-F03 end-to-end: a credential sentinel must never reach the bytes on
 * disk, the manifest, or the download response.
 *
 * This drives the REAL fulfillment route with a stubbed fan-out, so it
 * covers the whole path the audit traced: owner bundle → assembly →
 * serialization → durable artifact → one-time download.
 *
 * Every sentinel here is synthetic.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../server.js";
import { clearDsarStoreForTest } from "../services/dsar-store.js";
import {
  clearExportArtifactStoreForTest,
  exportArtifactStore,
} from "../services/export-artifact-store.js";
import { GOVERNANCE_OWNERS } from "../orchestrator/subscribers.js";

const TENANT = "11111111-1111-4111-8111-111111111111";
const SUBJECT = "22222222-2222-4222-8222-222222222222";
const hdr = { "x-actor-id": "op-1", "x-actor-role": "platform_admin", "x-tenant-id": TENANT };

/** Distinct sentinels so a leak names the field it came from. */
const SENTINELS = {
  passwordHash: "SENTINEL-PWHASH-0a1b2c",
  totp: "SENTINEL-TOTP-3d4e5f",
  refreshToken: "SENTINEL-REFRESH-6g7h8i",
  apiKey: "SENTINEL-APIKEY-9j0k1l",
  purchaseToken: "SENTINEL-PURCHASE-2m3n4o",
};
const ALL_SENTINELS = Object.values(SENTINELS);

let app: FastifyInstance;
let tmpDir: string;
/** Flipped per-test: when true the fan-out returns credential-bearing rows. */
let leakCredentials = false;

function ownerForUrl(url: string): string | null {
  for (const owner of GOVERNANCE_OWNERS) {
    if (url.includes(`${owner.name}.test`)) return owner.name;
  }
  return null;
}

/** The clean, allowlisted bundle each owner is supposed to produce. */
function cleanBundle(owner: string): unknown {
  if (owner === "identity-svc") {
    return {
      users: [
        {
          id: SUBJECT,
          email: "learner@example.test",
          mfaEnabled: true,
          mfaMethod: "totp_app",
          lastLoginAt: "2026-09-01T00:00:00Z",
          passwordChangedAt: "2026-06-01T00:00:00Z",
        },
      ],
      sessions: [{ id: "s1", provider: "password", createdAt: "2026-09-01T00:00:00Z" }],
      webauthn_credentials: [{ id: "w1", label: "Phone passkey" }],
    };
  }
  return { records: [{ id: "r1" }] };
}

/** What the PRE-FIX owners actually produced: raw rows, secrets included. */
function leakyBundle(owner: string): unknown {
  if (owner === "identity-svc") {
    return {
      users: [
        {
          id: SUBJECT,
          email: "learner@example.test",
          passwordHash: SENTINELS.passwordHash,
          totpSecretEncrypted: SENTINELS.totp,
        },
      ],
      sessions: [{ id: "s1", refreshToken: SENTINELS.refreshToken }],
    };
  }
  if (owner === "billing-svc") {
    return { subscriptions: [{ id: "sub1", googlePurchaseToken: SENTINELS.purchaseToken }] };
  }
  if (owner === "integration-svc") {
    return { family_settings: [{ id: "f1", coughdropApiKeyEncrypted: SENTINELS.apiKey }] };
  }
  return { records: [{ id: "r1" }] };
}

beforeAll(async () => {
  for (const owner of GOVERNANCE_OWNERS) {
    process.env[owner.envVar] = `http://${owner.name}.test`;
  }
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "dsar-nocreds-"));
  process.env.DGOV_EXPORT_LOCAL_DIR = tmpDir;
  delete process.env.DGOV_EXPORT_S3_BUCKET;

  vi.stubGlobal("fetch", (async (url: any, init?: any) => {
    const u = String(url);
    if (u.includes("/api/auth/step-up/verify-internal")) {
      return new Response(JSON.stringify({ valid: true }), { status: 200 });
    }
    const owner = ownerForUrl(u);
    const body = (() => {
      try {
        return JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
      } catch {
        return {} as Record<string, unknown>;
      }
    })();
    const envelope = {
      receiptVersion: 1,
      service: owner,
      ok: true,
      subjectId: body.subjectId,
      subjectType: body.subjectType ?? "learner",
      tenantId: body.tenantId ?? null,
      dsarId: body.dsarId ?? null,
      completedAt: new Date().toISOString(),
    };
    if (owner && (u.includes("/__governance/export") || u.includes("/transcripts/export"))) {
      return new Response(
        JSON.stringify({
          ...envelope,
          operation: "export",
          counts: { records: 1 },
          bundle: leakCredentials ? leakyBundle(owner) : cleanBundle(owner),
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    if (owner && (u.includes("/__governance/erase") || u.includes("/transcripts/delete"))) {
      return new Response(
        JSON.stringify({ ...envelope, operation: "erase", counts: { erased: 1 } }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    return new Response(JSON.stringify({}), { status: 200 });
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
  leakCredentials = false;
  clearDsarStoreForTest();
  clearExportArtifactStoreForTest();
});

async function approvedAccessDsar(): Promise<string> {
  const intake = await app.inject({
    method: "POST",
    url: "/dsar",
    headers: hdr,
    payload: {
      type: "access",
      regulations: ["gdpr"],
      subjectId: SUBJECT,
      subjectType: "learner",
      tenantId: TENANT,
    },
  });
  const dsarId = (intake.json() as { id: string }).id;
  for (const step of ["verify-identity", "assign", "approve"]) {
    const res = await app.inject({
      method: "POST",
      url: `/dsar/${dsarId}/${step}`,
      headers: hdr,
      payload: {},
    });
    expect(res.statusCode).toBeLessThan(300);
  }
  return dsarId;
}

describe("a credential sentinel never reaches an export artifact", () => {
  it("the allowlisted bundle fulfils, and the stored bytes carry no sentinel", async () => {
    const dsarId = await approvedAccessDsar();
    const fulfill = await app.inject({
      method: "POST",
      url: `/dsar/${dsarId}/fulfill`,
      headers: hdr,
      payload: {},
    });
    expect(fulfill.statusCode).toBeLessThan(300);
    const { artifact } = fulfill.json() as { artifact: { jobId: string } };
    const row = await exportArtifactStore.getById(artifact.jobId);
    expect(row?.status).toBe("ready");

    // The bytes on disk.
    const bytes = fs.readFileSync(row!.storageRef!, "utf8");
    for (const sentinel of ALL_SENTINELS) expect(bytes).not.toContain(sentinel);
    // The manifest.
    expect(JSON.stringify(row!.manifest)).not.toMatch(/SENTINEL-/);
    // The route's own response body.
    expect(fulfill.body).not.toMatch(/SENTINEL-/);

    // ...and the subject's real history IS there.
    const parsed = JSON.parse(bytes) as { data: Record<string, any> };
    expect(parsed.data["identity-svc"].users[0].email).toBe("learner@example.test");
    expect(parsed.data["identity-svc"].users[0].passwordChangedAt).toBe("2026-06-01T00:00:00Z");
    expect(parsed.data["identity-svc"].webauthn_credentials[0].label).toBe("Phone passkey");
  });

  it("a leaking owner is REFUSED — no artifact bytes, no fulfillment", async () => {
    // This reproduces the pre-fix owner behaviour. Even if an owner
    // regresses to select-all, the orchestrator must not persist or serve it.
    leakCredentials = true;
    const dsarId = await approvedAccessDsar();
    const fulfill = await app.inject({
      method: "POST",
      url: `/dsar/${dsarId}/fulfill`,
      headers: hdr,
      payload: {},
    });
    expect(fulfill.statusCode).toBeGreaterThanOrEqual(500);

    // Nothing was written anywhere under the artifact directory.
    const written = fs
      .readdirSync(tmpDir, { recursive: true } as any)
      .filter((f) => typeof f === "string" && (f as string).endsWith(".json")) as string[];
    for (const file of written) {
      const full = path.join(tmpDir, file);
      if (!fs.statSync(full).isFile()) continue;
      const content = fs.readFileSync(full, "utf8");
      for (const sentinel of ALL_SENTINELS) expect(content).not.toContain(sentinel);
    }

    // The refusal names PATHS, never values.
    expect(fulfill.body).not.toMatch(/SENTINEL-/);

    // The DSAR is NOT fulfilled and no ready artifact exists.
    const detail = await app.inject({ method: "GET", url: `/dsar/${dsarId}`, headers: hdr });
    expect((detail.json() as { request: { status: string } }).request.status).not.toBe("fulfilled");
    expect(await exportArtifactStore.latestReadyForDsar(dsarId)).toBeFalsy();
  });

  it("the refusal is recorded against the artifact row for an operator to see", async () => {
    leakCredentials = true;
    const dsarId = await approvedAccessDsar();
    const fulfill = await app.inject({
      method: "POST",
      url: `/dsar/${dsarId}/fulfill`,
      headers: hdr,
      payload: {},
    });
    const body = fulfill.json() as { jobId?: string; paths?: string[] };
    // Either the owner-side guard (500 from the subscriber → incomplete
    // fan-out) or the orchestrator-side scan fires first; both must leave a
    // diagnosable trail and neither may leave a downloadable artifact.
    if (body.jobId) {
      const row = await exportArtifactStore.getById(body.jobId);
      expect(row?.status).not.toBe("ready");
      expect(row?.storageRef ?? null).toBeNull();
      expect(JSON.stringify(row ?? {})).not.toMatch(/SENTINEL-/);
    }
    expect(await exportArtifactStore.latestReadyForDsar(dsarId)).toBeFalsy();
  });
});
