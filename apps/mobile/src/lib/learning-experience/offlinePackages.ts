import type { OfflineManifest } from "./types";
import { evaluateOfflineValidity, type OfflineGrantStatus } from "@aivo/aivo-intelligence-contracts";

export type OfflineFailureReason = "storage_full" | "integrity" | "not_eligible" | "network";
export type OfflinePackageStatus =
  | { state: "not_downloaded" }
  | { state: "downloading"; bytesDone: number; bytesTotal: number }
  | { state: "interrupted"; bytesDone: number; bytesTotal: number }
  | { state: "verifying" }
  | { state: "expired" }
  | { state: "update_needed" }
  | { state: "failed"; reason: OfflineFailureReason }
  | { state: "removing" };

export interface OfflineAssetFile {
  uri: string;
  bytes: number;
  sha256Verified: boolean;
  resumeData?: string;
}
export interface OfflinePackageRecord {
  accountId: string;
  packageId: string;
  version: string;
  manifest: OfflineManifest;
  status: OfflinePackageStatus;
  files: Record<string, OfflineAssetFile>;
  lastAuthorizedAt: string;
  lastContactMonotonicMs?: number;
  grantStatus?: OfflineGrantStatus;
}
export interface OfflinePackageStore {
  list(accountId: string): Promise<OfflinePackageRecord[]>;
  get(accountId: string, packageId: string): Promise<OfflinePackageRecord | null>;
  put(record: OfflinePackageRecord): Promise<void>;
  remove(accountId: string, packageId: string): Promise<void>;
}
export interface OfflinePackageFileSystem {
  freeBytes(): Promise<number>;
  destination(accountId: string, packageId: string, assetId: string): string;
  download(
    url: string,
    destination: string,
    resumeData: string | undefined,
    progress: (bytesDone: number, bytesTotal: number, resumeData?: string) => void,
  ): Promise<{ uri: string; bytes: number; resumeData?: string }>;
  removePackageFiles(accountId: string, packageId: string): Promise<void>;
  cancel?(accountId: string, packageId: string): Promise<void>;
}
export type HashFile = (uri: string) => Promise<string>;
export interface ManifestSignatureVerifier {
  verify(manifest: OfflineManifest, keys: unknown): Promise<boolean>;
}

export function offlinePackageDownloadsAvailable(_hashFile?: HashFile, _verifier?: ManifestSignatureVerifier): boolean {
  return false;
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
    grantStatus: record.grantStatus ?? "ready",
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

export async function downloadOfflinePackage(
  accountId: string,
  manifest: OfflineManifest,
  store: OfflinePackageStore,
  _fs: OfflinePackageFileSystem,
  _hashFile: HashFile,
  nowMs = Date.now(),
  _options: {
    verifier?: ManifestSignatureVerifier;
    manifestKeys?: unknown;
    assetUrls?: Record<string, string>;
    onReady?: (verified: Array<{ assetId: string; sha256: string; bytes: number }>) => Promise<boolean>;
    monotonicNowMs?: number;
  } = {},
): Promise<OfflinePackageRecord> {
  const previous = await store.get(accountId, manifest.packageId);
  const packageVersion = String(manifest.packageVersion);
  const record: OfflinePackageRecord = previous?.version === packageVersion
    ? { ...previous, manifest, lastAuthorizedAt: new Date(nowMs).toISOString() }
    : {
      accountId,
      packageId: manifest.packageId,
      version: packageVersion,
      manifest,
      status: { state: "not_downloaded" },
      files: {},
      lastAuthorizedAt: new Date(nowMs).toISOString(),
    };
  if (!offlinePolicyValid(manifest, manifest.serverTime, nowMs)) {
    record.status = { state: "expired" };
    await store.put(record);
    return record;
  }
  record.grantStatus = "issued";
  record.status = { state: "failed", reason: "integrity" };
  await store.put(record);
  return record;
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
