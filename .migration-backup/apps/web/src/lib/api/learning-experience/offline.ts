import type { Result } from "@/lib/contracts/types";
import { learningRead } from "./transport";

export interface OfflineCatalogPackage {
  packageId: string;
  packageKey: string;
  version: number;
  title: string;
  subjectKey: string;
  objectives: Array<{ ref: string; label?: string }>;
  languages: string[];
  accessModes: string[];
  totalBytes: number;
  worksOffline: string[];
  notAvailableOffline: string[];
  localFeedback: "practice_only" | "none";
  validity: { validDays: number; maxOfflineHours: number };
}

export interface OfflinePlatformCapability {
  support: "supported" | "limited";
  offlineRestart: boolean;
  backgroundDownload: boolean;
  reasons: string[];
  verification: string;
}

export interface OfflineCatalog {
  contract: "offline-package/v1";
  learnerId: string;
  asOf: string;
  packages: OfflineCatalogPackage[];
  platforms: Record<"ios" | "android" | "web", OfflinePlatformCapability>;
  limits: {
    revocation: string;
    remoteErasure: string;
    scoring: string;
  };
}

export function getOfflineCatalog(learnerId: string): Promise<Result<OfflineCatalog>> {
  return learningRead(`/api/learning/offline/catalog?learnerId=${encodeURIComponent(learnerId)}`);
}
