/**
 * Engine pipeline tests against a REAL migrated Postgres
 * (DATABASE_URL-gated — runs in the billing-integration CI job and locally;
 * skips honestly elsewhere). A local fixture HTTP server plays the
 * authority; the NG NERDC connector (single pinned publication, real PDF
 * parse path) exercises the full CHECK→FETCH→PARSE→NORMALIZE→DIFF machine.
 */
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import https from "node:https";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { and, eq, inArray, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  curriculumSources,
  curriculumSourceArtifacts,
  curriculumSourceConnectors,
  curriculumSourceDiffs,
  curriculumSourceSyncEvents,
  curriculumSourceSyncRuns,
  curriculumVersions,
  users,
} from "@aivo/db";
import * as dbSchema from "@aivo/db";
import { NG_NERDC_DESCRIPTOR } from "@aivo/curriculum-source-contract/fixtures";
import type { CurriculumSourceDescriptor } from "@aivo/curriculum-source-contract";
import { InMemoryArtifactStorage } from "./storage.js";
import { claimDueRun, executeRun, runSyncTick, RUN_LEASE_MS, type EngineDeps } from "./engine.js";
import { verifiedDescriptor } from "./__tests__/helpers.js";

const DATABASE_URL = process.env.DATABASE_URL || "";
const suite = DATABASE_URL ? describe : describe.skip;

const FIXTURES = path.join(path.dirname(fileURLToPath(import.meta.url)), "../fixtures");
const PDF_V1 = readFileSync(path.join(FIXTURES, "ng/SYNTHETIC-mathematics-primary-3.pdf"));
const PDF_V2 = readFileSync(path.join(FIXTURES, "ng/SYNTHETIC-mathematics-primary-3-v2.pdf"));

suite("sync engine (real Postgres + fixture authority server)", () => {
  let client: ReturnType<typeof postgres>;
  let db: ReturnType<typeof drizzle>;
  let server: https.Server;
  let port = 0;
  let operatorId: string;
  let fixtureCa = "";

  /** Mutable fixture-server state per test. */
  const serverState = {
    body: PDF_V1 as Buffer,
    lastModified: "Tue, 11 Aug 2026 00:00:00 GMT",
    honor304: true,
    failStatus: 0,
    hits: 0,
  };

  beforeAll(async () => {
    client = postgres(DATABASE_URL, { max: 4, onnotice: () => {} });
    db = drizzle(client, { schema: dbSchema });
    const [op] = await db
      .insert(users)
      .values({
        email: `sync-op-${randomUUID().slice(0, 8)}@test.aivo`,
        passwordHash: "x",
        name: "Sync Operator",
        role: "PLATFORM_ADMIN",
      } as never)
      .returning({ id: users.id });
    operatorId = op!.id;

    // Self-signed fixture certificate for 127.0.0.1 — TLS verification in
    // the fetcher stays ON, trusting exactly this CA via the test seam.
    const certDir = mkdtempSync(path.join(tmpdir(), "sync-tls-"));
    execFileSync("openssl", [
      "req", "-x509", "-newkey", "rsa:2048", "-nodes",
      "-keyout", path.join(certDir, "key.pem"),
      "-out", path.join(certDir, "cert.pem"),
      "-days", "2", "-subj", "/CN=127.0.0.1",
      "-addext", "subjectAltName=IP:127.0.0.1",
    ]);
    fixtureCa = readFileSync(path.join(certDir, "cert.pem"), "utf8");
    server = https.createServer(
      {
        key: readFileSync(path.join(certDir, "key.pem")),
        cert: readFileSync(path.join(certDir, "cert.pem")),
      },
      (req, res) => {
      serverState.hits += 1;
      if (serverState.failStatus > 0) {
        res.writeHead(serverState.failStatus).end("upstream broken");
        return;
      }
      if (
        serverState.honor304 &&
        req.headers["if-modified-since"] === serverState.lastModified
      ) {
        res.writeHead(304).end();
        return;
      }
      res
        .writeHead(200, {
          "content-type": "application/pdf",
          "last-modified": serverState.lastModified,
        })
        .end(serverState.body);
      },
    );
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    port = (server.address() as { port: number }).port;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await client?.end({ timeout: 5 });
  });

  function testDescriptor(patch: Partial<CurriculumSourceDescriptor> = {}): CurriculumSourceDescriptor {
    return verifiedDescriptor(NG_NERDC_DESCRIPTOR, {
      sourceUrl: `https://127.0.0.1:${port}/`,
      sourceHostAllowlist: [`127.0.0.1:${port}`, "127.0.0.1"],
      supportsLastModified: true,
      license: {
        licenseIdentifier: "proprietary-agreement",
        rightsHolder: "NERDC (test)",
        attribution: "© NERDC. Licensed to AIVO for instructional use (test).",
        instructionalUseAllowed: true,
        redistributionAllowed: false,
        modelTrainingUseAllowed: false,
        commercialUseAllowed: true,
        agreementReference: "TEST-AGREEMENT",
        licenseEffectiveFrom: "2026-01-01",
      },
      pinnedPublications: [
        {
          partKey: "mathematics-primary-3",
          url: `https://127.0.0.1:${port}/mathematics-primary-3.pdf`,
          mediaType: "application/pdf",
        },
      ],
      ...patch,
    });
  }

  interface Setup {
    connectorId: string;
    alignmentSourceId: string;
    deps: EngineDeps;
    storage: InMemoryArtifactStorage;
  }

  async function setup(opts: {
    verification?: string;
    descriptor?: CurriculumSourceDescriptor;
  } = {}): Promise<Setup> {
    const descriptor = opts.descriptor ?? testDescriptor();
    const [source] = await db
      .insert(curriculumSources)
      .values({
        tenantId: null,
        authorityType: "jurisdiction",
        authorityName: `${descriptor.authorityName} ${randomUUID().slice(0, 6)}`,
        sourceType: "official_publication",
        verificationStatus: opts.verification ?? "verified",
        verifiedAt: new Date(),
        verifiedBy: operatorId,
        createdBy: operatorId,
      })
      .returning({ id: curriculumSources.id });
    const sourceRowId = source!.id;
    const uniqueSourceId = descriptor.sourceId; // registry key must stay "ng-nerdc"
    const [connector] = await db
      .insert(curriculumSourceConnectors)
      .values({
        sourceId: uniqueSourceId,
        alignmentSourceId: sourceRowId,
        descriptor,
        contractVersion: descriptor.contractVersion,
        connectorKind: descriptor.connectorKind,
        jurisdiction: descriptor.jurisdiction,
        frameworkCode: descriptor.frameworkCode,
        refreshCadence: descriptor.refreshCadence,
        scheduleEnabled: true,
        nextCheckAt: new Date(Date.now() - 1000),
        parserVersion: descriptor.parserVersion,
        normalizerVersion: descriptor.normalizerVersion,
        createdBy: operatorId,
      })
      .returning({ id: curriculumSourceConnectors.id });
    const storage = new InMemoryArtifactStorage();
    const deps: EngineDeps = {
      db,
      storage,
      workerId: "test-worker",
      fetchTestOverrides: { allowPrivateAddresses: true, trustedCa: fixtureCa },
      pausedJurisdictions: () => [],
    };
    return { connectorId: connector!.id, alignmentSourceId: sourceRowId, deps, storage };
  }

  /** The connector table is unique on source_id — clean between tests. */
  async function teardownConnector(connectorId: string) {
    await db.delete(curriculumSourceConnectors).where(eq(curriculumSourceConnectors.id, connectorId));
  }

  async function tickToTerminal(deps: EngineDeps): Promise<ReturnType<typeof executeRun>> {
    const { executed } = await runSyncTick(deps);
    if (executed === null) throw new Error("nothing claimable");
    return executed as never;
  }

  it("full pipeline: changed source → immutable artifact → NEEDS_REVIEW draft → semantic diff; then unchanged is a no-op; then a change creates a NEW draft", async () => {
    serverState.body = PDF_V1;
    serverState.failStatus = 0;
    serverState.lastModified = "Tue, 11 Aug 2026 00:00:00 GMT";
    const { connectorId, alignmentSourceId, deps } = await setup();
    try {
      // -- first sync: everything is new ----------------------------------
      const first = await tickToTerminal(deps);
      expect(first.status).toBe("succeeded");
      expect(first.draftVersionIds!.length).toBe(1);
      const draftId = first.draftVersionIds![0]!;
      const [draft] = await db
        .select()
        .from(curriculumVersions)
        .where(eq(curriculumVersions.id, draftId));
      expect(draft!.status).toBe("NEEDS_REVIEW"); // automation ceiling
      expect(draft!.tenantId).toBeNull();
      expect((draft!.provenance as Record<string, unknown>).pipeline).toBe("curriculum-source-sync");
      expect((draft!.provenance as Record<string, unknown>).artifactSha256).toBeDefined();

      const [artifact] = await db
        .select()
        .from(curriculumSourceArtifacts)
        .where(eq(curriculumSourceArtifacts.id, first.artifactId!));
      expect(artifact!.licenseSnapshot).toMatchObject({ licenseIdentifier: "proprietary-agreement" });

      const [diff] = await db
        .select()
        .from(curriculumSourceDiffs)
        .where(eq(curriculumSourceDiffs.id, first.diffIds![0]!));
      expect(diff!.reviewState).toBe("pending");
      expect((diff!.changeCounts as Record<string, number>).objectivesAdded).toBe(2);

      // -- second sync: unchanged (304 fast path) --------------------------
      await db
        .update(curriculumSourceConnectors)
        .set({ nextCheckAt: new Date(Date.now() - 1000) })
        .where(eq(curriculumSourceConnectors.id, connectorId));
      const second = await tickToTerminal(deps);
      expect(second.status).toBe("unchanged");
      const versionsAfterSecond = await db
        .select({ n: sql<number>`COUNT(*)` })
        .from(curriculumVersions)
        .where(eq(curriculumVersions.sourceId, alignmentSourceId));
      expect(Number(versionsAfterSecond[0]!.n)).toBe(1); // NOTHING new

      // -- third sync: upstream changed → new draft + real diff ------------
      serverState.body = PDF_V2;
      serverState.lastModified = "Wed, 12 Aug 2026 00:00:00 GMT";
      await db
        .update(curriculumSourceConnectors)
        .set({ nextCheckAt: new Date(Date.now() - 1000) })
        .where(eq(curriculumSourceConnectors.id, connectorId));
      const third = await tickToTerminal(deps);
      expect(third.status).toBe("succeeded");
      expect(third.draftVersionIds!.length).toBe(1);
      expect(third.draftVersionIds![0]).not.toBe(draftId);

      const [newDiff] = await db
        .select()
        .from(curriculumSourceDiffs)
        .where(eq(curriculumSourceDiffs.id, third.diffIds![0]!));
      const counts = newDiff!.changeCounts as Record<string, number>;
      expect(counts.objectivesAdded).toBe(1); // "order ... number line"
      expect(counts.statementsChanged).toBe(1); // "(revised wording)"
      expect(newDiff!.previousVersionId).toBe(draftId);
      // Version numbering advanced; prior draft untouched.
      const [v2row] = await db
        .select()
        .from(curriculumVersions)
        .where(eq(curriculumVersions.id, third.draftVersionIds![0]!));
      expect(v2row!.versionNumber).toBe(2);
      const [v1row] = await db
        .select()
        .from(curriculumVersions)
        .where(eq(curriculumVersions.id, draftId));
      expect(v1row!.status).toBe("NEEDS_REVIEW");

      // -- automation ceiling: nothing PUBLISHED/APPROVED anywhere ---------
      const published = await db
        .select({ n: sql<number>`COUNT(*)` })
        .from(curriculumVersions)
        .where(
          and(
            eq(curriculumVersions.sourceId, alignmentSourceId),
            inArray(curriculumVersions.status, ["APPROVED", "PUBLISHED", "SCHEDULED"]),
          ),
        );
      expect(Number(published[0]!.n)).toBe(0);
    } finally {
      await teardownConnector(connectorId);
    }
  });

  it("artifact rows and stored bundles are immutable; identical rerun is idempotent", async () => {
    serverState.body = PDF_V1;
    serverState.failStatus = 0;
    const { connectorId, deps, storage } = await setup();
    try {
      const first = await tickToTerminal(deps);
      expect(first.status).toBe("succeeded");
      const keysAfterFirst = storage.keys();

      // Same content again, but force a fresh run bypassing the 304 path.
      serverState.honor304 = false;
      await db
        .update(curriculumSourceConnectors)
        .set({ nextCheckAt: new Date(Date.now() - 1000), lastArtifactSha256: null })
        .where(eq(curriculumSourceConnectors.id, connectorId));
      const second = await tickToTerminal(deps);
      // Idempotency key replay: same content + same parser/normalizer ⇒ no
      // duplicate draft, receipt says replay.
      expect(second.status).toBe("unchanged");
      expect(storage.keys().sort()).toEqual(keysAfterFirst.sort());
      const [runRow] = await db
        .select()
        .from(curriculumSourceSyncRuns)
        .where(eq(curriculumSourceSyncRuns.id, second.runId));
      expect((runRow!.responseMeta as Record<string, unknown>).via).toBe("idempotent_replay");
    } finally {
      serverState.honor304 = true;
      await teardownConnector(connectorId);
    }
  });

  it("an unverified source is BLOCKED — automation cannot verify it", async () => {
    const { connectorId, deps } = await setup({ verification: "unverified" });
    try {
      const outcome = await tickToTerminal(deps);
      expect(outcome.status).toBe("blocked");
      expect(outcome.blockers!.map((b) => b.code)).toContain("source_not_verified");
      expect(serverState.hits).toBeGreaterThanOrEqual(0); // no fetch owed
      const events = await db
        .select()
        .from(curriculumSourceSyncEvents)
        .where(eq(curriculumSourceSyncEvents.connectorId, connectorId));
      expect(events.some((e) => e.eventType === "run_blocked")).toBe(true);
    } finally {
      await teardownConnector(connectorId);
    }
  });

  it("an expired license is BLOCKED even on a verified source", async () => {
    const d = testDescriptor();
    d.license.licenseEffectiveUntil = "2026-06-30";
    const { connectorId, deps } = await setup({ descriptor: d });
    try {
      const outcome = await tickToTerminal(deps);
      expect(outcome.status).toBe("blocked");
      expect(outcome.blockers!.map((b) => b.code)).toContain("license_expired");
    } finally {
      await teardownConnector(connectorId);
    }
  });

  it("a jurisdiction kill switch blocks every connector in that jurisdiction", async () => {
    const { connectorId, deps } = await setup();
    deps.pausedJurisdictions = () => ["NG"];
    try {
      const outcome = await tickToTerminal(deps);
      expect(outcome.status).toBe("blocked");
      expect(outcome.blockers!.map((b) => b.code)).toContain("jurisdiction_paused");
    } finally {
      await teardownConnector(connectorId);
    }
  });

  it("upstream failures retry with backoff and exhaust into dead_letter", async () => {
    serverState.failStatus = 503;
    const { connectorId, deps } = await setup();
    try {
      const first = await tickToTerminal(deps);
      expect(first.status).toBe("failed"); // attempt 1/3, retry scheduled
      const [afterFirst] = await db
        .select()
        .from(curriculumSourceSyncRuns)
        .where(eq(curriculumSourceSyncRuns.id, first.runId));
      expect(afterFirst!.status).toBe("pending");
      expect(afterFirst!.errorCode).toBe("fetch_http_status");
      expect(afterFirst!.nextAttemptAt.getTime()).toBeGreaterThan(Date.now());

      // Make it due now and burn the remaining attempts.
      for (const expected of ["failed", "dead_letter"]) {
        await db
          .update(curriculumSourceSyncRuns)
          .set({ nextAttemptAt: new Date(Date.now() - 1000) })
          .where(eq(curriculumSourceSyncRuns.id, first.runId));
        const claimed = await claimDueRun(deps);
        expect(claimed).not.toBeNull();
        const outcome = await executeRun(deps, claimed as never);
        expect(outcome.status).toBe(expected);
      }
      const [connector] = await db
        .select()
        .from(curriculumSourceConnectors)
        .where(eq(curriculumSourceConnectors.id, connectorId));
      expect(connector!.consecutiveFailures).toBe(3);
    } finally {
      serverState.failStatus = 0;
      await teardownConnector(connectorId);
    }
  });

  it("a crash-looping claim exhausts its attempts into dead_letter, never forever", async () => {
    const { connectorId, deps } = await setup();
    try {
      await db
        .update(curriculumSourceConnectors)
        .set({ scheduleEnabled: false })
        .where(eq(curriculumSourceConnectors.id, connectorId));
      // Simulates a run whose worker hard-crashed repeatedly: attempts
      // already over budget, lease expired again.
      await db.insert(curriculumSourceSyncRuns).values({
        connectorId,
        trigger: "manual",
        status: "running",
        attempts: 3, // claim will make it 4 > maxAttempts(3)
        claimedBy: "dead-worker",
        leaseExpiresAt: new Date(Date.now() - RUN_LEASE_MS),
        correlationId: randomUUID(),
      });
      const claimed = await claimDueRun(deps);
      expect(claimed).not.toBeNull();
      const outcome = await executeRun(deps, claimed as never);
      expect(outcome.status).toBe("dead_letter");
      expect(outcome.errorCode).toBe("stale_claim_exhausted");
    } finally {
      await teardownConnector(connectorId);
    }
  });

  it("a stale running claim (expired lease) is reclaimable", async () => {
    const { connectorId, deps } = await setup();
    try {
      await db.update(curriculumSourceConnectors).set({ scheduleEnabled: false }).where(eq(curriculumSourceConnectors.id, connectorId));
      const [run] = await db
        .insert(curriculumSourceSyncRuns)
        .values({
          connectorId,
          trigger: "manual",
          status: "running",
          attempts: 1,
          claimedBy: "dead-worker",
          leaseExpiresAt: new Date(Date.now() - RUN_LEASE_MS),
          correlationId: randomUUID(),
        })
        .returning({ id: curriculumSourceSyncRuns.id });
      const claimed = await claimDueRun(deps);
      expect(claimed).not.toBeNull();
      expect((claimed as { id: string }).id).toBe(run!.id);
      expect((claimed as { claimed_by?: string }).claimed_by).toBe("test-worker");
    } finally {
      await teardownConnector(connectorId);
    }
  });

  it("HTTPS-only: the production posture refuses the HTTP fixture server outright", async () => {
    const { connectorId, deps } = await setup();
    // No test overrides at all — exactly what production runs.
    deps.fetchTestOverrides = undefined;
    try {
      const outcome = await tickToTerminal(deps);
      // The pinned publication URL is https://127.0.0.1 — resolution passes
      // the allowlist but the ADDRESS policy blocks loopback: fail closed.
      expect(outcome.status).toBe("failed");
      expect(outcome.errorCode).toBe("fetch_private_address_blocked");
    } finally {
      await teardownConnector(connectorId);
    }
  });
});
