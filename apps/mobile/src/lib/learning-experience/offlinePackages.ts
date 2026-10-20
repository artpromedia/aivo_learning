import type { OfflineManifest } from "./types";

export type OfflineFailureReason = "storage_full" | "integrity" | "not_eligible" | "network";
export type OfflinePackageStatus =
  | { state: "not_downloaded" }
  | { state: "downloading"; bytesDone: number; bytesTotal: number }
  | { state: "interrupted"; bytesDone: number; bytesTotal: number }
  | { state: "verifying" }
  | { state: "ready" }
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

export function offlinePackageDownloadsAvailable(hashFile?: HashFile): boolean {
  return typeof hashFile === "function";
}

export function offlinePolicyValid(
  policy: OfflineManifest["policy"],
  lastAuthorizedAt: string,
  nowMs: number,
): boolean {
  const issuedAt = Date.parse(policy.serverIssuedAt);
  const validUntil = Date.parse(policy.validUntil);
  const authorizedAt = Date.parse(lastAuthorizedAt);
  return Number.isFinite(issuedAt) && Number.isFinite(validUntil) && Number.isFinite(authorizedAt) &&
    nowMs >= issuedAt && nowMs <= validUntil &&
    nowMs - authorizedAt <= policy.maxOfflineHours * 60 * 60 * 1000;
}

export async function checkOfflinePackageValidity(
  accountId: string,
  packageId: string,
  currentVersion: string,
  nowMs: number,
  store: OfflinePackageStore,
): Promise<OfflinePackageRecord | null> {
  const record = await store.get(accountId, packageId);
  if (!record) return null;
  if (!offlinePolicyValid(record.manifest.policy, record.lastAuthorizedAt, nowMs)) record.status = { state: "expired" };
  else if (record.version !== currentVersion) record.status = { state: "update_needed" };
  await store.put(record);
  return record;
}

export async function downloadOfflinePackage(
  accountId: string,
  manifest: OfflineManifest,
  store: OfflinePackageStore,
  fs: OfflinePackageFileSystem,
  hashFile: HashFile,
  nowMs = Date.now(),
): Promise<OfflinePackageRecord> {
  const previous = await store.get(accountId, manifest.packageId);
  const record: OfflinePackageRecord = previous?.version === manifest.version
    ? { ...previous, manifest, lastAuthorizedAt: new Date(nowMs).toISOString() }
    : {
      accountId,
      packageId: manifest.packageId,
      version: manifest.version,
      manifest,
      status: { state: "not_downloaded" },
      files: {},
      lastAuthorizedAt: new Date(nowMs).toISOString(),
    };
  if (!offlinePolicyValid(manifest.policy, new Date(nowMs).toISOString(), nowMs)) {
    record.status = { state: "expired" };
    await store.put(record);
    return record;
  }
  const manifestBytes = manifest.assets.reduce((sum, asset) => sum + asset.bytes, 0);
  if (await fs.freeBytes() < manifestBytes) {
    record.status = { state: "failed", reason: "storage_full" };
    await store.put(record);
    return record;
  }
  let bytesDone = 0;
  const bytesTotal = manifestBytes;
  record.status = { state: "downloading", bytesDone, bytesTotal };
  await store.put(record);
  try {
    for (const asset of manifest.assets) {
      const existing = record.files[asset.assetId];
      if (existing?.sha256Verified) {
        if (asset.required) bytesDone += asset.bytes;
        continue;
      }
      const destination = fs.destination(accountId, manifest.packageId, asset.assetId);
      const downloaded = await fs.download(asset.url, destination, existing?.resumeData, (assetBytes, _assetTotal, resumeData) => {
        record.files[asset.assetId] = {
          uri: destination,
          bytes: assetBytes,
          sha256Verified: false,
          ...(resumeData ? { resumeData } : {}),
        };
        record.status = { state: "downloading", bytesDone: bytesDone + assetBytes, bytesTotal };
        void store.put(record);
      });
      record.files[asset.assetId] = {
        uri: downloaded.uri,
        bytes: downloaded.bytes || asset.bytes,
        sha256Verified: false,
        ...(downloaded.resumeData ? { resumeData: downloaded.resumeData } : {}),
      };
      if (asset.required) {
        record.status = { state: "verifying" };
        await store.put(record);
        const digest = (await hashFile(downloaded.uri)).toLowerCase();
        if (digest !== asset.sha256.toLowerCase()) {
          record.status = { state: "failed", reason: "integrity" };
          await store.put(record);
          return record;
        }
        record.files[asset.assetId].sha256Verified = true;
        bytesDone += asset.bytes;
      }
      record.status = { state: "downloading", bytesDone, bytesTotal };
      await store.put(record);
    }
    const requiredVerified = manifest.assets
      .filter((asset) => asset.required)
      .every((asset) => record.files[asset.assetId]?.sha256Verified);
    if (!requiredVerified) {
      record.status = { state: "failed", reason: "integrity" };
    } else {
      record.status = { state: "ready" };
    }
  } catch {
    record.status = { state: "interrupted", bytesDone, bytesTotal };
  }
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
