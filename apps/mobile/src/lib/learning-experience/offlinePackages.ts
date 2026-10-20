import { evaluateOfflineValidity, type OfflineGrantStatus, type OfflineOpDisposition } from "@aivo/aivo-intelligence-contracts";
import type { LxResult } from "./transportTypes";
import type { OfflineEvidenceState, OfflineManifest, OfflineOp } from "./types";
import type { OfflineOperationStore, QueuedOfflineOperation } from "./offlineOperations";

export type OfflineFailureReason = "storage_full" | "storage_insufficient" | "integrity" | "not_eligible" | "network" | "manifest_verification_unavailable";
export function offlineAssetRequestPath(url: string): string {
  return url.startsWith("/api/learning/")
    ? url.replace("/api/learning", "/api/bff/learning/api/learning")
    : url;
}

export type OfflinePackageStatus =
  | { state: "not_downloaded" }
  | { state: "downloading"; bytesDone: number; bytesTotal: number }
  | { state: "interrupted"; bytesDone: number; bytesTotal: number }
  | { state: "verifying" }
  | { state: "ready" }
  | { state: "expired" }
  | { state: "update_needed" }
  | { state: "failed"; reason: OfflineFailureReason; missing?: string[]; mismatched?: string[]; storage?: string }
  | { state: "removing" };

export interface OfflineAssetFile {
  uri: string;
  bytes: number;
  sha256?: string;
  sha256Verified: boolean;
  resumeData?: string;
}
export interface OfflinePackageRecord {
  accountId: string;
  packageId: string;
  version: string;
  manifest: OfflineManifest;
  assetUrls: Record<string, string>;
  status: OfflinePackageStatus;
  files: Record<string, OfflineAssetFile>;
  lastAuthorizedAt: string;
  lastContactMonotonicMs?: number;
  grantStatus?: OfflineGrantStatus;
  contactActions?: string[];
  evidenceState?: OfflineEvidenceState;
}
export interface OfflineManifestKeySet {
  algorithm: "Ed25519";
  signatureFormat: string;
  canonicalization: string;
  keys: Array<{
    keyId: string;
    algorithm: "Ed25519";
    publicKeyRaw: string;
    status: "current" | "previous";
    ephemeral: boolean;
  }>;
}
export interface OfflinePackageStore {
  list(accountId: string): Promise<OfflinePackageRecord[]>;
  get(accountId: string, packageId: string): Promise<OfflinePackageRecord | null>;
  put(record: OfflinePackageRecord): Promise<void>;
  remove(accountId: string, packageId: string): Promise<void>;
  getManifestKeys(accountId: string): Promise<OfflineManifestKeySet | null>;
  putManifestKeys(accountId: string, keys: OfflineManifestKeySet): Promise<void>;
  removeManifestKeys(accountId: string): Promise<void>;
}
export interface OfflinePackageFileSystem {
  freeBytes(): Promise<number>;
  destination(accountId: string, packageId: string, assetId: string): string;
  download(
    url: string,
    destination: string,
    resumeData: string | undefined,
    progress: (bytesDone: number, bytesTotal: number, resumeData?: string) => void,
    headers?: Record<string, string>,
  ): Promise<{ uri: string; bytes: number; resumeData?: string }>;
  removePackageFiles(accountId: string, packageId: string): Promise<void>;
  cancel?(accountId: string, packageId: string): Promise<void>;
}
export type HashFile = (uri: string) => Promise<string>;
export interface ManifestSignatureVerifier {
  verify(manifest: OfflineManifest, keys: OfflineManifestKeySet): Promise<boolean>;
}

export interface OfflineCatalogPackage {
  packageId: string;
  packageKey: string;
  version: number;
  title: string;
  objectives: Array<{ ref: string; label: string }>;
  languages: string[];
  accessModes: string[];
  totalBytes: number;
  worksOffline: string[];
  notAvailableOffline: string[];
  localFeedback: "practice_only" | "none";
}
export interface OfflineGrantResponse {
  grant: { id: string; status: OfflineGrantStatus };
  manifest: OfflineManifest;
  assetUrls: Record<string, string>;
}
export interface OfflineReadyResponse {
  ready: boolean;
  status: OfflineGrantStatus;
  missing: string[];
  mismatched: string[];
  storage: "ok" | "insufficient" | "unknown";
}
export interface OfflineContactResponse {
  grantId: string;
  status: OfflineGrantStatus;
  usable: boolean;
  reasons: string[];
  actions: string[];
  validity: { valid: boolean; reason?: string; expiresAt?: string };
  evidenceState: OfflineEvidenceState;
  notAfter: string;
  serverTime: string;
}
export interface OfflineReconcileResponse {
  results: Array<{
    opId: string;
    disposition: string;
    reason?: string | null;
    result?: { completion?: { allowed: boolean; sessionId: string; evidenceState?: string } };
  }>;
  evidenceState: OfflineEvidenceState;
  serverTime: string;
}
export interface OfflinePackageTransport {
  createGrant(input: {
    accountId: string;
    learnerId: string;
    packageId: string;
    deviceId: string;
    platform: "ios" | "android";
    freeBytes: number;
  }): Promise<LxResult<OfflineGrantResponse>>;
  manifestKeys(): Promise<LxResult<OfflineManifestKeySet>>;
  ready(grantId: string, deviceId: string, verified: Array<{ assetId: string; sha256: string; bytes: number }>, freeBytes: number): Promise<LxResult<OfflineReadyResponse>>;
  contact(grantId: string, input: {
    deviceId: string;
    deviceNow: string;
    lastServerTime: string;
    monotonicElapsedSinceContactMs: number;
  }): Promise<LxResult<OfflineContactResponse>>;
  reconcile(grantId: string, input: { deviceId: string; ops: Array<{ opId: string; kind: OfflineOp["kind"]; payload: unknown }> }): Promise<LxResult<OfflineReconcileResponse>>;
  remove(grantId: string, deviceId: string): Promise<LxResult<unknown>>;
  completeSession(sessionId: string, observation: unknown, opId: string): Promise<LxResult<unknown>>;
}

export class OfflinePackageLifecycleError extends Error {
  readonly code: string;

  constructor(code: string) {
    super(code);
    this.name = "OfflinePackageLifecycleError";
    this.code = code;
  }
}

export class OfflineDownloadInterruptedError extends Error {
  readonly bytesDone: number;
  readonly bytesTotal: number;
  readonly resumeData?: string;

  constructor(
    message: string,
    bytesDone: number,
    bytesTotal: number,
    resumeData?: string,
  ) {
    super(message);
    this.name = "OfflineDownloadInterruptedError";
    this.bytesDone = bytesDone;
    this.bytesTotal = bytesTotal;
    this.resumeData = resumeData;
  }
}

export function offlinePackageDownloadsAvailable(hashFile?: HashFile, verifier?: ManifestSignatureVerifier): boolean {
  return Boolean(hashFile && verifier);
}

export function offlinePolicyValid(
  manifest: OfflineManifest,
  lastAuthorizedAt: string,
  nowMs: number,
  monotonicElapsedSinceContactMs = 0,
): boolean {
  const validity = evaluateOfflineValidity({
    grantStatus: "ready",
    notAfter: new Date(manifest.notAfter),
    lastServerTime: new Date(lastAuthorizedAt || manifest.serverTime),
    deviceNow: new Date(nowMs),
    monotonicElapsedSinceContactMs,
    policy: manifest.policy,
  });
  return validity.valid;
}

export async function checkOfflinePackageValidity(
  accountId: string,
  packageId: string,
  currentVersion: string,
  nowMs: number,
  store: OfflinePackageStore,
  monotonicNowMs = globalThis.performance?.now?.() ?? 0,
): Promise<OfflinePackageRecord | null> {
  const record = await store.get(accountId, packageId);
  if (!record) return null;
  const elapsed = Math.max(0, monotonicNowMs - (record.lastContactMonotonicMs ?? monotonicNowMs));
  const validity = evaluateOfflineValidity({
    grantStatus: record.grantStatus ?? "issued",
    notAfter: new Date(record.manifest.notAfter),
    lastServerTime: new Date(record.lastAuthorizedAt || record.manifest.serverTime),
    deviceNow: new Date(nowMs),
    monotonicElapsedSinceContactMs: elapsed,
    policy: record.manifest.policy,
  });
  if (!validity.valid) record.status = { state: "expired" };
  else if (record.version !== currentVersion) record.status = { state: "update_needed" };
  await store.put(record);
  return record;
}

function failed(result: LxResult<unknown>): never {
  const code = result.ok ? "unavailable" : result.error ?? `http_${result.status ?? "unknown"}`;
  throw new OfflinePackageLifecycleError(code);
}

export async function downloadOfflinePackage(
  input: {
    accountId: string;
    learnerId: string;
    packageId: string;
    packageVersion: number;
    deviceId: string;
    platform: "ios" | "android";
  },
  dependencies: {
    store: OfflinePackageStore;
    fs: OfflinePackageFileSystem;
    hashFile: HashFile;
    verifier?: ManifestSignatureVerifier;
    transport: OfflinePackageTransport;
    now?: () => number;
    monotonicNow?: () => number;
    assetHeaders?: Record<string, string>;
  },
): Promise<OfflinePackageRecord> {
  const { store, fs, hashFile, verifier, transport } = dependencies;
  if (!verifier) throw new OfflinePackageLifecycleError("manifest_verification_unavailable");
  const now = dependencies.now ?? Date.now;
  const monotonicNow = dependencies.monotonicNow ?? (() => globalThis.performance?.now?.() ?? 0);
  const previous = await store.get(input.accountId, input.packageId);
  let manifest = previous?.manifest;
  let assetUrls = previous?.assetUrls;
  const previousElapsed = previous
    ? Math.max(0, monotonicNow() - (previous.lastContactMonotonicMs ?? monotonicNow()))
    : 0;
  const previousNeedsNewGrant = Boolean(previous && (
    ["expired", "revoked", "removed", "recalled", "update_required"].includes(previous.grantStatus ?? "") ||
    !offlinePolicyValid(previous.manifest, previous.lastAuthorizedAt, now(), previousElapsed)
  ));
  let createdGrant = false;

  if (!manifest || !assetUrls || String(manifest.packageVersion) !== String(input.packageVersion) || previousNeedsNewGrant) {
    const freeBytes = await fs.freeBytes();
    const grant = await transport.createGrant({
      accountId: input.accountId,
      learnerId: input.learnerId,
      packageId: input.packageId,
      deviceId: input.deviceId,
      platform: input.platform,
      freeBytes,
    });
    if (!grant.ok) return failed(grant);
    manifest = grant.data.manifest;
    assetUrls = grant.data.assetUrls;
    createdGrant = true;
  }

  const keyResult = await transport.manifestKeys();
  if (!keyResult.ok) return failed(keyResult);
  const keys = keyResult.data;
  if (
    keys.algorithm !== "Ed25519" ||
    manifest.accountUserId !== input.accountId ||
    manifest.learnerId !== input.learnerId ||
    manifest.packageId !== input.packageId ||
    String(manifest.packageVersion) !== String(input.packageVersion) ||
    !(await verifier.verify(manifest, keys))
  ) {
    const mismatch = manifest.accountUserId !== input.accountId || manifest.learnerId !== input.learnerId;
    throw new OfflinePackageLifecycleError(mismatch ? "account_mismatch" : "manifest_signature_invalid");
  }

  if (previous && previous.version !== String(manifest.packageVersion)) {
    await fs.removePackageFiles(input.accountId, input.packageId);
  }
  await store.putManifestKeys(input.accountId, keys);
  const nowIso = manifest.serverTime || new Date(now()).toISOString();
  const record: OfflinePackageRecord = previous?.version === String(manifest.packageVersion)
    ? {
      ...previous,
      manifest,
      assetUrls,
      lastAuthorizedAt: nowIso,
      ...(createdGrant ? { lastContactMonotonicMs: monotonicNow() } : {}),
    }
    : {
      accountId: input.accountId,
      packageId: input.packageId,
      version: String(manifest.packageVersion),
      manifest,
      assetUrls,
      status: { state: "not_downloaded" },
      files: {},
      lastAuthorizedAt: nowIso,
      lastContactMonotonicMs: monotonicNow(),
      grantStatus: "issued",
    };
  record.status = { state: "verifying" };
  record.grantStatus = "issued";
  await store.put(record);

  const verified: Array<{ assetId: string; sha256: string; bytes: number }> = [];
  const localMissing: string[] = [];
  const localMismatches: string[] = [];
  const requiredBytes = manifest.assets.filter((asset) => asset.required).reduce((total, asset) => total + asset.bytes, 0);
  for (const asset of manifest.assets) {
    const existing = record.files[asset.assetId];
    if (existing?.sha256Verified && existing.sha256 === asset.sha256 && existing.bytes === asset.bytes) {
      try {
        if ((await hashFile(existing.uri)).toLowerCase() === asset.sha256) {
          verified.push({ assetId: asset.assetId, sha256: asset.sha256, bytes: asset.bytes });
          continue;
        }
        localMismatches.push(asset.assetId);
      } catch {
        record.files[asset.assetId] = { uri: fs.destination(input.accountId, input.packageId, asset.assetId), bytes: 0, sha256Verified: false };
      }
    }
    const url = assetUrls[asset.assetId];
    if (!url) {
      if (asset.required) localMissing.push(asset.assetId);
      continue;
    }
    const destination = fs.destination(input.accountId, input.packageId, asset.assetId);
    let progressWrites = Promise.resolve();
    record.status = { state: "downloading", bytesDone: 0, bytesTotal: requiredBytes };
    try {
      const downloaded = await fs.download(
        url,
        destination,
        record.files[asset.assetId]?.resumeData,
        (bytesDone, bytesTotal, resumeData) => {
          record.files[asset.assetId] = { uri: destination, bytes: bytesDone, sha256Verified: false, resumeData };
          record.status = { state: "downloading", bytesDone, bytesTotal: bytesTotal || requiredBytes };
          progressWrites = progressWrites.then(() => store.put(record));
        },
        dependencies.assetHeaders,
      );
      await progressWrites;
      const sha256 = (await hashFile(downloaded.uri)).toLowerCase();
      const file = { uri: downloaded.uri, bytes: downloaded.bytes, sha256, sha256Verified: sha256 === asset.sha256 };
      record.files[asset.assetId] = file;
      if (file.sha256Verified && file.bytes === asset.bytes) {
        verified.push({ assetId: asset.assetId, sha256, bytes: file.bytes });
      } else {
        localMismatches.push(asset.assetId);
      }
      await store.put(record);
    } catch (error) {
      await progressWrites;
      const interrupted = error instanceof OfflineDownloadInterruptedError ? error : null;
      const priorFile = record.files[asset.assetId];
      record.files[asset.assetId] = {
        uri: destination,
        bytes: interrupted?.bytesDone ?? priorFile?.bytes ?? 0,
        sha256Verified: false,
        ...(interrupted?.resumeData ?? priorFile?.resumeData ? { resumeData: interrupted?.resumeData ?? priorFile?.resumeData } : {}),
      };
      record.status = { state: "interrupted", bytesDone: record.files[asset.assetId].bytes, bytesTotal: asset.bytes };
      await store.put(record);
      return record;
    }
  }

  record.status = { state: "verifying" };
  await store.put(record);
  const freeBytes = await fs.freeBytes();
  const ready = await transport.ready(manifest.grantId, input.deviceId, verified, freeBytes);
  if (!ready.ok) {
    const reason: OfflineFailureReason = ready.error === "storage_insufficient" ? "storage_insufficient" : ready.kind === "offline" ? "network" : "integrity";
    record.status = { state: "failed", reason, mismatched: localMismatches };
    await store.put(record);
    return record;
  }
  record.grantStatus = ready.data.status;
  record.lastAuthorizedAt = manifest.serverTime || new Date(now()).toISOString();
  record.lastContactMonotonicMs = monotonicNow();
  if (ready.data.ready && ready.data.status === "ready") {
    record.status = { state: "ready" };
  } else {
    record.status = {
      state: "failed",
      reason: ready.data.storage === "insufficient" ? "storage_insufficient" : "integrity",
      missing: [...new Set([
        ...ready.data.missing,
        ...localMissing,
        ...manifest.assets.filter((asset) => asset.required && !verified.some((item) => item.assetId === asset.assetId)).map((asset) => asset.assetId),
      ])],
      mismatched: [...new Set([...ready.data.mismatched, ...localMismatches])],
      storage: ready.data.storage,
    };
  }
  await store.put(record);
  return record;
}

export async function contactAndReconcileOfflinePackage(
  input: {
    accountId: string;
    learnerId: string;
    packageId: string;
    packageVersion: string;
    deviceId: string;
    deviceNow?: string;
  },
  dependencies: {
    store: OfflinePackageStore;
    operationStore: OfflineOperationStore;
    fs: OfflinePackageFileSystem;
    transport: OfflinePackageTransport;
    monotonicNow?: () => number;
    onPendingValidation?: (record: OfflinePackageRecord) => void;
  },
): Promise<{ record: OfflinePackageRecord | null; reconciled: number; pendingValidation: boolean; actions: string[] }> {
  const record = await dependencies.store.get(input.accountId, input.packageId);
  if (!record || !record.manifest.grantId) {
    return { record, reconciled: 0, pendingValidation: false, actions: [] };
  }
  const monotonicNow = dependencies.monotonicNow ?? (() => globalThis.performance?.now?.() ?? 0);
  const contact = await dependencies.transport.contact(record.manifest.grantId, {
    deviceId: input.deviceId,
    deviceNow: input.deviceNow ?? new Date().toISOString(),
    lastServerTime: record.lastAuthorizedAt || record.manifest.serverTime,
    monotonicElapsedSinceContactMs: Math.max(0, monotonicNow() - (record.lastContactMonotonicMs ?? monotonicNow())),
  });
  if (!contact.ok) {
    const body = contact.body as { error?: { recovery?: { action?: string } } } | null;
    if (body?.error?.recovery?.action === "remove_download_preserve_work") {
      await removeOfflinePackage(input.accountId, input.packageId, dependencies.store, dependencies.fs);
      return { record: null, reconciled: 0, pendingValidation: true, actions: ["remove_download_preserve_work"] };
    }
    throw new OfflinePackageLifecycleError(contact.error ?? "contact_failed");
  }

  record.grantStatus = contact.data.status;
  record.contactActions = contact.data.actions;
  record.evidenceState = contact.data.evidenceState;
  record.lastAuthorizedAt = contact.data.serverTime;
  record.lastContactMonotonicMs = monotonicNow();
  if (!contact.data.validity.valid) {
    record.status = { state: "expired" };
  } else if (record.version !== input.packageVersion) {
    record.status = { state: "update_needed" };
  } else if (
    contact.data.status === "ready" &&
    record.manifest.assets.filter((asset) => asset.required).every((asset) => {
      const file = record.files[asset.assetId];
      return file?.sha256Verified && file.sha256 === asset.sha256 && file.bytes === asset.bytes;
    })
  ) {
    record.status = { state: "ready" };
  }
  await dependencies.store.put(record);

  if (contact.data.actions.includes("remove_download")) {
    await dependencies.transport.remove(record.manifest.grantId, input.deviceId).catch(() => undefined);
    await removeOfflinePackage(input.accountId, input.packageId, dependencies.store, dependencies.fs);
    return { record: null, reconciled: 0, pendingValidation: true, actions: contact.data.actions };
  }
  if (!contact.data.actions.includes("continue") || record.status.state !== "ready" || record.grantStatus !== "ready") {
    const operations = await dependencies.operationStore.list(input.accountId);
    const pending = operations.some((operation) => operation.packageId === input.packageId && operation.packageVersion === input.packageVersion);
    return { record, reconciled: 0, pendingValidation: pending, actions: contact.data.actions };
  }

  const all = await dependencies.operationStore.list(input.accountId);
  const matching = all.filter((operation) =>
    operation.learnerId === input.learnerId &&
    operation.packageId === input.packageId &&
    operation.packageVersion === input.packageVersion);
  const retained = new Map(all.map((operation) => [operation.opId, operation]));
  let reconciled = 0;
  let completionReturned = false;
  for (let offset = 0; offset < matching.length; offset += 200) {
    const batch = matching.slice(offset, offset + 200);
    const response = await dependencies.transport.reconcile(record.manifest.grantId, {
      deviceId: input.deviceId,
      ops: batch.map((operation) => ({
        opId: operation.opId,
        kind: operation.kind,
        payload: reconcilePayload(operation),
      })),
    });
    if (!response.ok) throw new OfflinePackageLifecycleError(response.error ?? "reconcile_failed");
    reconciled += batch.length;
    record.evidenceState = response.data.evidenceState;
    if (record.evidenceState === "pending_validation") {
      await dependencies.store.put(record);
      dependencies.onPendingValidation?.({ ...record });
    }
    for (const result of response.data.results) {
      const operation = retained.get(result.opId);
      if (!operation) continue;
      const completion = result.result?.completion;
      if (operation.kind === "completion_ready" && completion?.allowed && completion.sessionId) {
        const completed = await dependencies.transport.completeSession(completion.sessionId, operation.payload, operation.opId);
        if (completed.ok) {
          retained.delete(operation.opId);
          completionReturned = true;
          const completedBody = completed.data as { offline?: { evidenceState?: OfflineEvidenceState } } | null;
          record.evidenceState = completedBody?.offline?.evidenceState;
          continue;
        }
        retained.set(operation.opId, { ...operation, pendingValidation: true });
        record.evidenceState = "pending_validation";
        continue;
      }
      if (result.disposition === "accepted" || result.disposition === "duplicate") {
        retained.delete(operation.opId);
      } else {
        retained.set(operation.opId, {
          ...operation,
          outcome: result.disposition as OfflineOpDisposition,
          reason: result.reason ?? undefined,
        });
      }
    }
    if (record.evidenceState === "pending_validation") {
      for (const operation of batch) {
        if (operation.kind === "completion_ready" && retained.has(operation.opId)) {
          retained.set(operation.opId, { ...operation, pendingValidation: true });
        }
      }
    }
  }
  const pendingCompletion = [...retained.values()].some((operation) =>
    operation.packageId === input.packageId &&
    operation.packageVersion === input.packageVersion &&
    operation.kind === "completion_ready" &&
    operation.pendingValidation);
  if (completionReturned && !pendingCompletion && record.evidenceState === "pending_validation") {
    record.evidenceState = undefined;
  }
  await dependencies.operationStore.put(input.accountId, [...retained.values()]);
  if (reconciled > 0) await dependencies.store.put(record);
  return {
    record,
    reconciled,
    pendingValidation: [...retained.values()].some((operation) => operation.packageId === input.packageId && operation.packageVersion === input.packageVersion && operation.pendingValidation),
    actions: contact.data.actions,
  };
}

export async function purgeOfflinePackageAccount(
  accountId: string,
  store: OfflinePackageStore,
  operationStore: OfflineOperationStore,
  fs: OfflinePackageFileSystem,
): Promise<void> {
  const records = await store.list(accountId);
  await Promise.all(records.map(async (record) => {
    await fs.removePackageFiles(accountId, record.packageId);
    await store.remove(accountId, record.packageId);
  }));
  await Promise.all([store.removeManifestKeys(accountId), operationStore.put(accountId, [])]);
}

export async function cancelOfflinePackageDownload(
  accountId: string,
  packageId: string,
  store: OfflinePackageStore,
  fs: OfflinePackageFileSystem,
): Promise<OfflinePackageRecord | null> {
  const record = await store.get(accountId, packageId);
  if (!record) return null;
  await fs.cancel?.(accountId, packageId);
  const status = record.status;
  record.status = status.state === "downloading"
    ? { state: "interrupted", bytesDone: status.bytesDone, bytesTotal: status.bytesTotal }
    : status;
  await store.put(record);
  return record;
}

function reconcilePayload(operation: QueuedOfflineOperation): unknown {
  if (operation.kind !== "artifact_revision" || !operation.payload || typeof operation.payload !== "object" || Array.isArray(operation.payload)) {
    return operation.payload;
  }
  const payload = operation.payload as Record<string, unknown>;
  const allowedKeys = ["artifactId", "clientRevisionId", "baseRevisionId", "content", "mediaIds", "changeNote"];
  return Object.fromEntries(allowedKeys.filter((key) => payload[key] !== undefined).map((key) => [key, payload[key]]));
}

export async function removeOfflinePackage(
  accountId: string,
  packageId: string,
  store: OfflinePackageStore,
  fs: OfflinePackageFileSystem,
): Promise<void> {
  const record = await store.get(accountId, packageId);
  if (record) {
    record.status = { state: "removing" };
    await store.put(record);
  }
  await fs.removePackageFiles(accountId, packageId);
  await store.remove(accountId, packageId);
}

export function offlinePackageStorageBytes(record: OfflinePackageRecord): number {
  return Object.values(record.files).reduce((total, asset) => total + asset.bytes, 0);
}
