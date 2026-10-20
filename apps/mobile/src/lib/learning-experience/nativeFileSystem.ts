import * as FileSystem from "expo-file-system/legacy";
import type { OfflinePackageFileSystem } from "./offlinePackages";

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
  async download(url, destination, resumeData, progress) {
    const directory = destination.slice(0, destination.lastIndexOf("/") + 1);
    await FileSystem.makeDirectoryAsync(directory, { intermediates: true });
    const task = FileSystem.createDownloadResumable(
      url,
      destination,
      {},
      (event) => progress(event.totalBytesWritten, event.totalBytesExpectedToWrite, task.savable().resumeData),
      resumeData,
    );
    activeDownloads.set(destination, task);
    try {
      const result = resumeData ? await task.resumeAsync() : await task.downloadAsync();
      if (!result) throw new Error("Download interrupted");
      const info = await FileSystem.getInfoAsync(result.uri);
      return { uri: result.uri, bytes: info.exists && "size" in info ? info.size : 0 };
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
