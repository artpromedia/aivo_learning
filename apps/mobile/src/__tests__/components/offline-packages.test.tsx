import assert from "node:assert/strict";
import {
  checkOfflinePackageValidity,
  contactAndReconcileOfflinePackage,
  downloadOfflinePackage,
  OfflineDownloadInterruptedError,
  offlineAssetRequestPath,
  purgeOfflinePackageAccount,
  type ManifestSignatureVerifier,
  type OfflineManifestKeySet,
  type OfflinePackageFileSystem,
  type OfflinePackageRecord,
  type OfflinePackageStore,
  type OfflinePackageTransport,
} from "../../lib/learning-experience/offlinePackages";
import { createManifestSignatureVerifier } from "../../lib/learning-experience/manifestSignatureVerifier";
import type { OfflineOperationStore, QueuedOfflineOperation } from "../../lib/learning-experience/offlineOperations";
import type { OfflineManifest } from "../../lib/learning-experience/types";
import type { LxResult } from "../../lib/learning-experience/transportTypes";
import signatureVector from "../fixtures/offline-manifest-signature-vector.json";

const test = it;
const hash = "a".repeat(64);
const now = Date.now();

test("routes service-relative package assets through the learning BFF", () => {
  assert.equal(
    offlineAssetRequestPath("/api/learning/offline/grants/grant-1/assets/asset-1"),
    "/api/bff/learning/api/learning/offline/grants/grant-1/assets/asset-1",
  );
  assert.equal(offlineAssetRequestPath("https://assets.example.test/package.asset"), "https://assets.example.test/package.asset");
});

function manifest(overrides: Partial<OfflineManifest> = {}): OfflineManifest {
  return {
    accountUserId: "account-1",
    learnerId: "learner-1",
    packageId: "package-1",
    packageVersion: 1,
    grantId: "grant-1",
    deviceIdHash: "device-hash",
    issuedAt: new Date(now).toISOString(),
    notAfter: new Date(now + 60 * 60 * 1000).toISOString(),
    serverTime: new Date(now).toISOString(),
    policy: { validDays: 14, maxOfflineHours: 72, rollbackToleranceSeconds: 300 },
    assets: [{ assetId: "asset-1", sha256: hash, bytes: 8, required: true }],
    signature: "ed25519:key-1:signature",
    ...overrides,
  } as OfflineManifest;
}

const keys: OfflineManifestKeySet = {
  algorithm: "Ed25519",
  signatureFormat: "ed25519:<keyId>:<base64>",
  canonicalization: "canonical-json",
  keys: [{ keyId: "key-1", algorithm: "Ed25519", publicKeyRaw: "AA==", status: "current", ephemeral: false }],
};

const vectorKeys: OfflineManifestKeySet = {
  algorithm: "Ed25519",
  signatureFormat: "ed25519:<keyId>:<base64>",
  canonicalization: "canonical-json",
  keys: [{
    keyId: signatureVector.keyId,
    algorithm: "Ed25519",
    publicKeyRaw: signatureVector.publicKeyRaw,
    status: "current",
    ephemeral: false,
  }],
};

function tamper(value: unknown): unknown {
  if (typeof value === "string") return `${value}-tampered`;
  if (typeof value === "number") return value + 1;
  if (typeof value === "boolean") return !value;
  if (Array.isArray(value)) return [...value, "tampered"];
  if (value && typeof value === "object") return { ...value, tampered: true };
  return "tampered";
}

test("verifies the fixed offline manifest signature vector and rejects tampering", async () => {
  const verifier = createManifestSignatureVerifier(() => false);
  const manifest = signatureVector.manifest as OfflineManifest;
  assert.equal(await verifier.verify(manifest, vectorKeys), true);

  for (const [field, value] of Object.entries(manifest)) {
    if (field === "signature") continue;
    assert.equal(await verifier.verify({ ...manifest, [field]: tamper(value) } as OfflineManifest, vectorKeys), false, `tampered ${field} must fail`);
  }
  assert.equal(await verifier.verify({ ...manifest, signature: `${manifest.signature}x` }, vectorKeys), false);
  const [vectorKey] = vectorKeys.keys;
  const changedPublicKey = `${vectorKey.publicKeyRaw[0] === "A" ? "B" : "A"}${vectorKey.publicKeyRaw.slice(1)}`;
  assert.equal(await verifier.verify(manifest, { ...vectorKeys, keys: [{ ...vectorKey, publicKeyRaw: changedPublicKey }] }), false);
});

test("rejects ephemeral offline manifest keys in production", async () => {
  const verifier = createManifestSignatureVerifier(() => true);
  const manifest = signatureVector.manifest as OfflineManifest;
  const ephemeralKeys = {
    ...vectorKeys,
    keys: vectorKeys.keys.map((key) => ({ ...key, ephemeral: true })),
  };
  assert.equal(await verifier.verify(manifest, ephemeralKeys), false);
});

function success<T>(data: T): LxResult<T> {
  return { ok: true, data };
}

function failure(error: string): LxResult<never> {
  return { ok: false, kind: "conflict", status: null, error, body: null };
}

class MemoryPackageStore implements OfflinePackageStore {
  records = new Map<string, OfflinePackageRecord>();
  manifestKeys: OfflineManifestKeySet | null = null;

  async list(accountId: string) {
    return [...this.records.values()].filter((record) => record.accountId === accountId);
  }
  async get(accountId: string, packageId: string) {
    return this.records.get(`${accountId}:${packageId}`) ?? null;
  }
  async put(record: OfflinePackageRecord) {
    this.records.set(`${record.accountId}:${record.packageId}`, record);
  }
  async remove(accountId: string, packageId: string) {
    this.records.delete(`${accountId}:${packageId}`);
  }
  async getManifestKeys() {
    return this.manifestKeys;
  }
  async putManifestKeys(_accountId: string, value: OfflineManifestKeySet) {
    this.manifestKeys = value;
  }
  async removeManifestKeys() {
    this.manifestKeys = null;
  }
}

class MemoryOperationStore implements OfflineOperationStore {
  operations: QueuedOfflineOperation[] = [];
  async list() {
    return this.operations;
  }
  async put(_accountId: string, operations: QueuedOfflineOperation[]) {
    this.operations = operations;
  }
}

class MemoryFileSystem implements OfflinePackageFileSystem {
  free = 1024;
  downloads: Array<{ resumeData?: string; headers?: Record<string, string> }> = [];
  removed: string[] = [];
  downloadImpl?: OfflinePackageFileSystem["download"];

  async freeBytes() {
    return this.free;
  }
  destination(accountId: string, packageId: string, assetId: string) {
    return `${accountId}/${packageId}/${assetId}`;
  }
  async download(url: string, destination: string, resumeData: string | undefined, progress: Parameters<OfflinePackageFileSystem["download"]>[3], headers?: Record<string, string>) {
    this.downloads.push({ resumeData, headers });
    if (this.downloadImpl) return this.downloadImpl(url, destination, resumeData, progress, headers);
    progress(8, 8);
    return { uri: destination, bytes: 8 };
  }
  async removePackageFiles(_accountId: string, packageId: string) {
    this.removed.push(packageId);
  }
}

const verifier: ManifestSignatureVerifier = { verify: async () => true };

function transport(overrides: Partial<OfflinePackageTransport> = {}): OfflinePackageTransport {
  const base: OfflinePackageTransport = {
    createGrant: async () => success({
      grant: { id: "grant-1", status: "issued" },
      manifest: manifest(),
      assetUrls: { "asset-1": "/assets/asset-1" },
    }),
    manifestKeys: async () => success(keys),
    ready: async () => success({ ready: true, status: "ready", missing: [], mismatched: [], storage: "ok" }),
    contact: async () => success({
      grantId: "grant-1",
      status: "ready",
      usable: true,
      reasons: [],
      actions: ["continue"],
      validity: { valid: true },
      evidenceState: "validated",
      notAfter: new Date(now + 60_000).toISOString(),
      serverTime: new Date(now).toISOString(),
    }),
    reconcile: async (_grantId, input) => success({
      results: input.ops.map(({ opId }) => ({ opId, disposition: "accepted" })),
      evidenceState: "validated",
      serverTime: new Date(now).toISOString(),
    }),
    remove: async () => success({}),
    completeSession: async () => success({}),
  };
  return { ...base, ...overrides };
}

function downloadInput() {
  return {
    accountId: "account-1",
    learnerId: "learner-1",
    packageId: "package-1",
    packageVersion: 1,
    deviceId: "device-1",
    platform: "ios" as const,
  };
}

test("download lifecycle persists a verified manifest and becomes Ready only from the server", async () => {
  const store = new MemoryPackageStore();
  const fs = new MemoryFileSystem();
  const order: string[] = [];
  const grantRequests: unknown[] = [];
  const result = await downloadOfflinePackage(downloadInput(), {
    store,
    fs,
    hashFile: async () => hash,
    verifier: { verify: async () => { order.push("verify"); return true; } },
    transport: transport({
      createGrant: async (input) => { order.push("grant"); grantRequests.push(input); return success({
        grant: { id: "grant-1", status: "issued" }, manifest: manifest(), assetUrls: { "asset-1": "/asset" },
      }); },
      manifestKeys: async () => { order.push("keys"); return success(keys); },
      ready: async (_grantId, _deviceId, verified) => {
        order.push("ready");
        assert.deepEqual(verified, [{ assetId: "asset-1", sha256: hash, bytes: 8 }]);
        return success({ ready: true, status: "ready", missing: [], mismatched: [], storage: "ok" });
      },
    }),
  });

  assert.deepEqual(order, ["grant", "keys", "verify", "ready"]);
  assert.deepEqual(grantRequests, [{
    accountId: "account-1",
    learnerId: "learner-1",
    packageId: "package-1",
    deviceId: "device-1",
    platform: "ios",
    freeBytes: 1024,
  }]);
  assert.equal(result.status.state, "ready");
  assert.equal(result.grantStatus, "ready");
  assert.equal((await store.get("account-1", "package-1"))?.manifest.grantId, "grant-1");
  assert.equal(store.manifestKeys?.algorithm, "Ed25519");
});

test("asset mismatch is reported and never becomes Ready", async () => {
  const fs = new MemoryFileSystem();
  let submitted: unknown;
  const result = await downloadOfflinePackage(downloadInput(), {
    store: new MemoryPackageStore(),
    fs,
    hashFile: async () => "b".repeat(64),
    verifier,
    transport: transport({
      ready: async (_grantId, _deviceId, verified) => {
        submitted = verified;
        return success({ ready: false, status: "issued", missing: ["asset-1"], mismatched: ["asset-1"], storage: "ok" });
      },
    }),
  });

  assert.deepEqual(submitted, []);
  assert.equal(result.status.state, "failed");
  if (result.status.state === "failed") {
    assert.deepEqual(result.status.missing, ["asset-1"]);
    assert.deepEqual(result.status.mismatched, ["asset-1"]);
  }
});

test("storage_insufficient is surfaced without claiming Ready", async () => {
  const ready = await downloadOfflinePackage(downloadInput(), {
    store: new MemoryPackageStore(),
    fs: new MemoryFileSystem(),
    hashFile: async () => hash,
    verifier,
    transport: transport({ createGrant: async () => failure("storage_insufficient") }),
  }).then(() => null, (error: unknown) => error);
  assert.equal((ready as { code?: string } | null)?.code, "storage_insufficient");

  const record = await downloadOfflinePackage(downloadInput(), {
    store: new MemoryPackageStore(),
    fs: new MemoryFileSystem(),
    hashFile: async () => hash,
    verifier,
    transport: transport({
      ready: async () => success({ ready: false, status: "issued", missing: ["asset-1"], mismatched: [], storage: "insufficient" }),
    }),
  });
  assert.equal(record.status.state, "failed");
  if (record.status.state === "failed") assert.equal(record.status.reason, "storage_insufficient");
});

test("interrupted asset downloads resume with the saved transfer data", async () => {
  const store = new MemoryPackageStore();
  const fs = new MemoryFileSystem();
  fs.downloadImpl = async (_url, _destination, resumeData, progress) => {
    if (!resumeData) {
      progress(4, 8, "resume-token");
      throw new OfflineDownloadInterruptedError("connection lost", 4, 8, "resume-token");
    }
    progress(8, 8);
    return { uri: "account-1/package-1/asset-1", bytes: 8 };
  };
  const dependencies = {
    store, fs, hashFile: async () => hash, verifier, transport: transport(),
  };
  const interrupted = await downloadOfflinePackage(downloadInput(), dependencies);
  assert.equal(interrupted.status.state, "interrupted");
  if (interrupted.status.state === "interrupted") assert.equal(interrupted.status.bytesDone, 4);

  const resumed = await downloadOfflinePackage(downloadInput(), dependencies);
  assert.equal(fs.downloads[1]?.resumeData, "resume-token");
  assert.equal(resumed.status.state, "ready");
});

test("expired grants fail local monotonic validity checks", async () => {
  const store = new MemoryPackageStore();
  const record: OfflinePackageRecord = {
    accountId: "account-1",
    packageId: "package-1",
    version: "1",
    manifest: manifest({ notAfter: new Date(now - 1000).toISOString() }),
    assetUrls: {},
    status: { state: "ready" },
    files: {},
    lastAuthorizedAt: new Date(now - 2000).toISOString(),
    lastContactMonotonicMs: 10,
    grantStatus: "ready",
  };
  await store.put(record);
  const checked = await checkOfflinePackageValidity("account-1", "package-1", "1", now, store, 20);
  assert.equal(checked?.status.state, "expired");
});

test("account purge removes files, manifests, keys, and queued operations", async () => {
  const store = new MemoryPackageStore();
  const operations = new MemoryOperationStore();
  const fs = new MemoryFileSystem();
  await store.put({
    accountId: "account-1",
    packageId: "package-1",
    version: "1",
    manifest: manifest(),
    assetUrls: {},
    status: { state: "ready" },
    files: {},
    lastAuthorizedAt: new Date(now).toISOString(),
  });
  await store.putManifestKeys("account-1", keys);
  operations.operations = [{
    opId: "op-1", kind: "progress", createdAt: new Date(now).toISOString(), payload: {},
    learnerId: "learner-1", packageId: "package-1", packageVersion: "1",
  }];

  await purgeOfflinePackageAccount("account-1", store, operations, fs);
  assert.deepEqual(await store.list("account-1"), []);
  assert.equal(store.manifestKeys, null);
  assert.deepEqual(operations.operations, []);
  assert.deepEqual(fs.removed, ["package-1"]);
});

test("does not contact or reconcile a package without a grant id", async () => {
  const store = new MemoryPackageStore();
  const operations = new MemoryOperationStore();
  const record: OfflinePackageRecord = {
    accountId: "account-1",
    packageId: "package-1",
    version: "1",
    manifest: manifest({ grantId: "" }),
    assetUrls: {},
    status: { state: "ready" },
    files: {},
    lastAuthorizedAt: new Date(now).toISOString(),
  };
  await store.put(record);
  const calls: string[] = [];
  const result = await contactAndReconcileOfflinePackage({
    accountId: "account-1",
    learnerId: "learner-1",
    packageId: "package-1",
    packageVersion: "1",
    deviceId: "device-1",
  }, {
    store,
    operationStore: operations,
    fs: new MemoryFileSystem(),
    transport: transport({
      contact: async () => { calls.push("contact"); throw new Error("unexpected contact"); },
      reconcile: async () => { calls.push("reconcile"); throw new Error("unexpected reconcile"); },
    }),
  });

  assert.deepEqual(calls, []);
  assert.equal(result.record?.status.state, "ready");
  assert.equal(result.reconciled, 0);
});

test("contact precedes bounded reconciliation and pending validation lasts through completion", async () => {
  const store = new MemoryPackageStore();
  const operations = new MemoryOperationStore();
  const events: string[] = [];
  const record: OfflinePackageRecord = {
    accountId: "account-1",
    packageId: "package-1",
    version: "1",
    manifest: manifest(),
    assetUrls: {},
    status: { state: "ready" },
    files: {},
    lastAuthorizedAt: new Date(now).toISOString(),
    lastContactMonotonicMs: 0,
    grantStatus: "ready",
  };
  await store.put(record);
  operations.operations = Array.from({ length: 201 }, (_, index) => ({
    opId: `op-${index}`,
    kind: index === 0 ? "completion_ready" as const : index === 1 ? "artifact_revision" as const : "progress" as const,
    createdAt: new Date(now).toISOString(),
    payload: index === 1
      ? { artifactId: "artifact-1", clientRevisionId: "client-revision-1", baseRevisionId: "base-revision", content: { kind: "text", text: "updated" }, mediaIds: ["media-1"], changeNote: "updated", contributions: ["must-not-send"] }
      : { index },
    learnerId: "learner-1",
    packageId: "package-1",
    packageVersion: "1",
  }));
  const reconcileSizes: number[] = [];
  const reconciledOpIds: string[][] = [];
  const reconciledArtifactPayloads: unknown[] = [];
  let completeResolve: ((result: LxResult<unknown>) => void) | undefined;
  let pendingResolve: (() => void) | undefined;
  const pending = new Promise<void>((resolve) => { pendingResolve = resolve; });
  const api = transport({
    contact: async () => { events.push("contact"); return success({
      grantId: "grant-1", status: "ready", usable: true, reasons: [], actions: ["continue"],
      validity: { valid: true }, evidenceState: "pending_validation",
      notAfter: new Date(now + 60_000).toISOString(), serverTime: new Date(now).toISOString(),
    }); },
    reconcile: async (_grantId, input) => {
      events.push("reconcile");
      reconcileSizes.push(input.ops.length);
      reconciledOpIds.push(input.ops.map((operation) => operation.opId));
      reconciledArtifactPayloads.push(...input.ops.filter((operation) => operation.kind === "artifact_revision").map((operation) => operation.payload));
      return success({
        results: input.ops.map((operation) => ({
          opId: operation.opId,
          disposition: "accepted",
          ...(operation.kind === "completion_ready" ? { result: { completion: { allowed: true, sessionId: "lesson-session-1" } } } : {}),
        })),
        evidenceState: "pending_validation",
        serverTime: new Date(now).toISOString(),
      });
    },
    completeSession: async (_sessionId, observation, opId) => {
      events.push("complete");
      assert.deepEqual(observation, { index: 0 });
      assert.equal(opId, "op-0");
      return new Promise((resolve) => { completeResolve = resolve; });
    },
  });

  const running = contactAndReconcileOfflinePackage({
    accountId: "account-1", learnerId: "learner-1", packageId: "package-1", packageVersion: "1", deviceId: "device-1",
  }, {
    store, operationStore: operations, fs: new MemoryFileSystem(), transport: api,
    onPendingValidation: (pendingRecord) => {
      assert.equal(pendingRecord.evidenceState, "pending_validation");
      pendingResolve?.();
    },
  });
  await pending;
  assert.deepEqual(events, ["contact", "reconcile", "complete"]);
  assert.deepEqual(reconcileSizes, [200]);
  assert.deepEqual(reconciledArtifactPayloads, [{
    artifactId: "artifact-1",
    clientRevisionId: "client-revision-1",
    baseRevisionId: "base-revision",
    content: { kind: "text", text: "updated" },
    mediaIds: ["media-1"],
    changeNote: "updated",
  }]);
  assert.equal((await store.get("account-1", "package-1"))?.evidenceState, "pending_validation");
  completeResolve?.(success({ offline: { evidenceState: "validated" } }));

  const result = await running;
  assert.deepEqual(events, ["contact", "reconcile", "complete", "reconcile"]);
  assert.deepEqual(reconcileSizes, [200, 1]);
  assert.equal(reconciledOpIds.flat().length, 201);
  assert.equal(reconciledOpIds[0]?.[0], "op-0");
  assert.equal(reconciledOpIds[1]?.[0], "op-200");
  assert.deepEqual(result.actions, ["continue"]);
  assert.equal(result.pendingValidation, false);
  assert.notEqual(result.record?.evidenceState, "pending_validation");
  assert.deepEqual(operations.operations, []);
});
