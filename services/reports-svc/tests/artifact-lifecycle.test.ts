/**
 * End-to-end artifact lifecycle over the HTTP routes + Postgres-persistence
 * shim: render → S3 upload → pointer persisted (no bytes) → download answers
 * with a short-lived presigned URL (302, so plain fetches of downloadUrl
 * still receive bytes). Covers restart/multi-replica pointer resolution and
 * backwards compatibility with legacy base64 result rows.
 */
import { describe, expect, it, beforeEach } from "vitest";
import type { FastifyInstance } from "fastify";
import { mockClient } from "aws-sdk-client-mock";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { buildApp } from "../src/server.js";
import { resetStore } from "../src/store.js";
import { S3ArtifactStore, setArtifactStore } from "../src/artifact-store.js";

const s3Mock = mockClient(S3Client);

function hdr(role: string, tenantId = "tenant-springfield", actorId = "admin-1") {
  return { "x-actor-id": actorId, "x-actor-role": role, "x-tenant-id": tenantId };
}

function makeStore(): S3ArtifactStore {
  return new S3ArtifactStore({
    bucket: "reports-test-bucket",
    kmsKeyId: "arn:aws:kms:us-east-1:000000000000:key/test-cmk",
    client: new S3Client({
      region: "us-east-1",
      credentials: { accessKeyId: "test-access-key", secretAccessKey: "test-secret" },
    }),
  });
}

/**
 * Minimal stand-in for the drizzle handle persistence.ts uses. The JSON
 * round-trip mirrors the jsonb column — if a Buffer ever leaked into the
 * serialized state it would surface here as {"type":"Buffer",...}.
 */
function fakeRuntimeStateDb() {
  const holder: { state: unknown } = { state: null };
  const db = {
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => (holder.state ? [{ state: holder.state }] : []),
        }),
      }),
    }),
    insert: () => ({
      values: (v: { state: unknown }) => ({
        onConflictDoUpdate: async () => {
          holder.state = JSON.parse(JSON.stringify(v.state));
        },
      }),
    }),
  };
  return { holder, db };
}

function legacyStateWithBase64Run(body: string) {
  // Shape written by persistence.ts BEFORE object storage: base64 result
  // bytes inline on the run.
  return {
    runs: [
      {
        id: "run_legacy",
        reportId: "enrollment-by-school",
        tenantId: "tenant-springfield",
        format: "csv",
        params: { tenantId: "tenant-springfield" },
        status: "succeeded",
        rowCount: 2,
        error: null,
        lineage: null,
        cacheKey: "legacy-cache-key",
        cached: false,
        requestedBy: "admin-1",
        createdAt: "2026-01-01T00:00:00.000Z",
        completedAt: "2026-01-01T00:00:05.000Z",
        result: {
          buffer: Buffer.from(body, "utf8").toString("base64"),
          contentType: "text/csv; charset=utf-8",
          extension: "csv",
        },
      },
    ],
    schedules: [],
    cache: [],
    quota: [],
  };
}

beforeEach(() => {
  s3Mock.reset();
  s3Mock.on(PutObjectCommand).resolves({});
  resetStore();
});

async function runReport(app: FastifyInstance): Promise<string> {
  const run = await app.inject({
    method: "POST",
    url: "/api/reports/enrollment-by-school/run",
    headers: hdr("district_admin"),
    payload: { params: { tenantId: "tenant-springfield" }, format: "csv" },
  });
  expect(run.statusCode).toBe(202);
  return run.json().runId as string;
}

describe("run lifecycle with the S3 artifact store", () => {
  it("uploads on success, persists the pointer (never bytes), and downloads via presigned 302", async () => {
    const { holder, db } = fakeRuntimeStateDb();
    const app = await buildApp({ db, artifactStore: makeStore(), retentionSweep: false });

    const runId = await runReport(app);

    // Uploaded once, SSE-KMS + checksum, under the tenant-scoped key.
    const puts = s3Mock.commandCalls(PutObjectCommand);
    expect(puts).toHaveLength(1);
    const putInput = puts[0].args[0].input;
    expect(putInput.Key).toBe(`tenants/tenant-springfield/reports/${runId}.csv`);
    expect(putInput.ServerSideEncryption).toBe("aws:kms");
    expect(putInput.ChecksumSHA256).toBeTruthy();

    // Persisted state carries the pointer + checksum and NO result bytes.
    const persisted = JSON.stringify(holder.state);
    expect(persisted).toContain(`"objectKey":"tenants/tenant-springfield/reports/${runId}.csv"`);
    expect(persisted).toMatch(/"sha256":"[0-9a-f]{64}"/);
    expect(persisted).not.toContain('"result"');
    expect(persisted).not.toContain('"resultBuffer"');
    expect(persisted).not.toContain('"buffer"');

    // Status keeps the same downloadUrl contract as before.
    const status = await app.inject({
      method: "GET",
      url: `/api/reports/runs/${runId}`,
      headers: hdr("district_admin"),
    });
    expect(status.json().status).toBe("succeeded");
    expect(status.json().downloadUrl).toBe(`/api/reports/runs/${runId}/download`);

    // Download responds 302 → presigned URL (browsers/fetch follow it), with
    // {url, expiresAt} in the body for API clients.
    const dl = await app.inject({
      method: "GET",
      url: `/api/reports/runs/${runId}/download`,
      headers: hdr("district_admin"),
    });
    expect(dl.statusCode).toBe(302);
    expect(dl.headers.location).toContain(`/tenants/tenant-springfield/reports/${runId}.csv`);
    expect(dl.headers.location).toContain("X-Amz-Signature=");
    expect(dl.headers.location).toContain("X-Amz-Expires=300");
    const body = dl.json();
    expect(body.url).toBe(dl.headers.location);
    expect(new Date(body.expiresAt).getTime()).toBeGreaterThan(Date.now());
  });

  it("authorization still gates the presigned URL (cross-tenant caller gets 403, no URL)", async () => {
    const { db } = fakeRuntimeStateDb();
    const app = await buildApp({ db, artifactStore: makeStore(), retentionSweep: false });
    const runId = await runReport(app);

    const dl = await app.inject({
      method: "GET",
      url: `/api/reports/runs/${runId}/download`,
      headers: hdr("school_admin", "tenant-riverdale", "outsider-1"),
    });
    expect(dl.statusCode).toBe(403);
    expect(dl.headers.location).toBeUndefined();
  });

  it("restart / second replica: a fresh instance resolves the persisted pointer", async () => {
    const { db } = fakeRuntimeStateDb();
    const replicaA = await buildApp({ db, artifactStore: makeStore(), retentionSweep: false });
    const runId = await runReport(replicaA);

    // Simulate a restart / a different replica: wipe process memory, build a
    // new app with a NEW artifact-store instance over the same bucket + the
    // same persisted runtime-state row.
    resetStore();
    const replicaB = await buildApp({ db, artifactStore: makeStore(), retentionSweep: false });

    const status = await replicaB.inject({
      method: "GET",
      url: `/api/reports/runs/${runId}`,
      headers: hdr("district_admin"),
    });
    expect(status.json().status).toBe("succeeded");
    expect(status.json().downloadUrl).toBe(`/api/reports/runs/${runId}/download`);

    const dl = await replicaB.inject({
      method: "GET",
      url: `/api/reports/runs/${runId}/download`,
      headers: hdr("district_admin"),
    });
    expect(dl.statusCode).toBe(302);
    expect(dl.headers.location).toContain(`/tenants/tenant-springfield/reports/${runId}.csv`);
  });
});

describe("legacy persisted state (base64 result buffers)", () => {
  const csv = "School,Enrollment\nSpringfield Elementary,42\n";

  it("with an artifact store configured: marked unavailable (honest 410), never re-uploaded", async () => {
    const { holder, db } = fakeRuntimeStateDb();
    holder.state = legacyStateWithBase64Run(csv);
    const app = await buildApp({ db, artifactStore: makeStore(), retentionSweep: false });

    const status = await app.inject({
      method: "GET",
      url: "/api/reports/runs/run_legacy",
      headers: hdr("district_admin"),
    });
    expect(status.json().status).toBe("succeeded");
    expect(status.json().downloadUrl).toBeNull(); // honest: bytes cannot be served

    const dl = await app.inject({
      method: "GET",
      url: "/api/reports/runs/run_legacy/download",
      headers: hdr("district_admin"),
    });
    expect(dl.statusCode).toBe(410);
    expect(dl.json().error).toBe("ARTIFACT_UNAVAILABLE");
    expect(dl.json().detail).toMatch(/Re-run the report/);

    // Hydration must not push legacy bytes to S3 (it runs on every request).
    expect(s3Mock.commandCalls(PutObjectCommand)).toHaveLength(0);
  });

  it("without an artifact store (dev): legacy bytes keep downloading, but are dropped from the row on next persist", async () => {
    const { holder, db } = fakeRuntimeStateDb();
    holder.state = legacyStateWithBase64Run(csv);
    const app = await buildApp({ db, artifactStore: null, retentionSweep: false });

    const dl = await app.inject({
      method: "GET",
      url: "/api/reports/runs/run_legacy/download",
      headers: hdr("district_admin"),
    });
    expect(dl.statusCode).toBe(200);
    expect(dl.headers["content-type"]).toContain("text/csv");
    expect(dl.body).toBe(csv);

    // A mutation triggers persist → the row is upgraded to pointer-only.
    await runReport(app);
    const persisted = JSON.stringify(holder.state);
    expect(persisted).not.toContain('"buffer"');
    expect(persisted).toContain('"objectKey":null');

    // In-memory bytes survive re-hydration within this process (checksums
    // match), so the legacy run still downloads until restart…
    const again = await app.inject({
      method: "GET",
      url: "/api/reports/runs/run_legacy/download",
      headers: hdr("district_admin"),
    });
    expect(again.statusCode).toBe(200);
    expect(again.body).toBe(csv);

    // …after a restart the bytes are gone and the service says so honestly.
    resetStore();
    const restarted = await buildApp({ db, artifactStore: null, retentionSweep: false });
    const afterRestart = await restarted.inject({
      method: "GET",
      url: "/api/reports/runs/run_legacy/download",
      headers: hdr("district_admin"),
    });
    expect(afterRestart.statusCode).toBe(410);
    expect(afterRestart.json().error).toBe("ARTIFACT_UNAVAILABLE");
  });
});

describe("dev fallback (no store, no db)", () => {
  it("still serves bytes inline exactly like before", async () => {
    setArtifactStore(null);
    const app = await buildApp({ db: null, artifactStore: null, retentionSweep: false });
    const runId = await runReport(app);

    const dl = await app.inject({
      method: "GET",
      url: `/api/reports/runs/${runId}/download`,
      headers: hdr("district_admin"),
    });
    expect(dl.statusCode).toBe(200);
    expect(dl.headers["content-type"]).toContain("text/csv");
    expect(dl.headers["content-disposition"]).toContain("enrollment-by-school");
    expect(dl.body).toContain("Springfield Elementary");
    expect(s3Mock.commandCalls(PutObjectCommand)).toHaveLength(0);
  });
});
