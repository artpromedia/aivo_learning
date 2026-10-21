import * as FileSystem from "expo-file-system/legacy";
import * as Crypto from "expo-crypto";
import { apiUrl, authHeaders } from "@/lib/api/wire/base";
import { offlineAssetRequestPath, OfflineDownloadInterruptedError, type HashFile, type OfflinePackageFileSystem } from "./offlinePackages";

const accountPath = (accountId: string) => encodeURIComponent(accountId || "anonymous");
const activeDownloads = new Map<string, { pauseAsync: () => Promise<unknown> }>();
const packagePath = (accountId: string, packageId: string) =>
  `${FileSystem.documentDirectory ?? ""}learning-experience/${accountPath(accountId)}/${encodeURIComponent(packageId)}/`;

export const nativeOfflinePackageFileSystem: OfflinePackageFileSystem = {
  async freeBytes() {
    return FileSystem.getFreeDiskStorageAsync();
  },
  destination(accountId, packageId, assetId) {
    return `${packagePath(accountId, packageId)}${encodeURIComponent(assetId)}.asset`;
  },
  async download(url, destination, resumeData, progress, headers = {}) {
    const directory = destination.slice(0, destination.lastIndexOf("/") + 1);
    await FileSystem.makeDirectoryAsync(directory, { intermediates: true });
    let task: ReturnType<typeof FileSystem.createDownloadResumable>;
    task = FileSystem.createDownloadResumable(
      apiUrl(offlineAssetRequestPath(url)),
      destination,
      { headers: { ...(authHeaders() as Record<string, string>), ...headers } },
      (event) => progress(event.totalBytesWritten, event.totalBytesExpectedToWrite, task.savable().resumeData ?? undefined),
      resumeData,
    );
    activeDownloads.set(destination, task);
    try {
      const result = resumeData ? await task.resumeAsync() : await task.downloadAsync();
      if (!result) throw new Error("Download interrupted");
      const info = await FileSystem.getInfoAsync(result.uri);
      return { uri: result.uri, bytes: info.exists && "size" in info ? info.size : 0 };
    } catch (error) {
      await task.pauseAsync().catch(() => undefined);
      const info = await FileSystem.getInfoAsync(destination).catch(() => null);
      const bytesDone = info?.exists && "size" in info ? info.size : 0;
      const saved = task.savable();
      throw new OfflineDownloadInterruptedError(
        error instanceof Error ? error.message : "Download interrupted",
        bytesDone,
        bytesDone,
        saved.resumeData ?? undefined,
      );
    } finally {
      activeDownloads.delete(destination);
    }
  },
  async removePackageFiles(accountId, packageId) {
    await FileSystem.deleteAsync(packagePath(accountId, packageId), { idempotent: true });
  },
  async cancel(accountId, packageId) {
    const prefix = packagePath(accountId, packageId);
    await Promise.all([...activeDownloads.entries()]
      .filter(([destination]) => destination.startsWith(prefix))
      .map(async ([destination, task]) => {
        await task.pauseAsync().catch(() => undefined);
        activeDownloads.delete(destination);
      }));
  },
};

function decodeBase64(value: string): Uint8Array {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const bytes: number[] = [];
  let accumulator = 0;
  let bits = 0;
  for (const character of value) {
    if (character === "=") break;
    const digit = alphabet.indexOf(character);
    if (digit < 0) continue;
    accumulator = (accumulator << 6) | digit;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((accumulator >> bits) & 0xff);
    }
  }
  return Uint8Array.from(bytes);
}

export const hashOfflinePackageFile: HashFile = async (uri) => {
  const encoded = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
  const bytes = decodeBase64(encoded);
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  const digest = await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, buffer);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
};
