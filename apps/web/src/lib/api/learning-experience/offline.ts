import { lxCall, type LxResult } from "./transport";

export interface OfflineSupport {
  localPractice: boolean;
  artifactEditing: boolean;
  speech: "unsupported" | "on_device";
  generation: "unsupported";
}

export interface OfflinePackage {
  packageId: string;
  version: string;
  title: string;
  objectives: string[];
  sizeBytes: number;
  accessModes: string[];
  languages: string[];
  supports: OfflineSupport;
}

export function getOfflineCatalog(learnerId: string): Promise<LxResult<{ packages: OfflinePackage[] }>> {
  return lxCall(`/api/bff/content/api/content/offline/catalog?learnerId=${encodeURIComponent(learnerId)}`);
}
