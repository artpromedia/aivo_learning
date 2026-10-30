import "server-only";
import { svcJsonMeta } from "./server";
import type { D05Read } from "./d05-read-state";
import {
  releaseCandidatesSchema,
  releaseBlockersSchema,
  type ReleaseCandidates,
  type ReleaseBlockers,
} from "./release-evidence";

export async function readReleaseCandidates(): Promise<
  D05Read<ReleaseCandidates>
> {
  const readAt = new Date().toISOString();
  try {
    const response = await svcJsonMeta(
      "admin",
      "/api/admin-svc/release/candidates",
    );
    if (!response.ok)
      return {
        state:
          response.reason === "forbidden"
            ? "permission_limited"
            : "unavailable",
        data: null,
        readAt,
      };
    return {
      state: "ok",
      data: releaseCandidatesSchema.parse(response.body),
      readAt: new Date().toISOString(),
    };
  } catch {
    return { state: "unavailable", data: null, readAt };
  }
}
export async function readReleaseBlockers(
  candidateId: string,
): Promise<D05Read<ReleaseBlockers>> {
  const readAt = new Date().toISOString();
  try {
    const response = await svcJsonMeta(
      "admin",
      `/api/admin-svc/release/candidates/${encodeURIComponent(candidateId)}/blockers`,
    );
    if (!response.ok)
      return {
        state:
          response.reason === "forbidden"
            ? "permission_limited"
            : "unavailable",
        data: null,
        readAt,
      };
    return {
      state: "ok",
      data: releaseBlockersSchema.parse(response.body),
      readAt: new Date().toISOString(),
    };
  } catch {
    return { state: "unavailable", data: null, readAt };
  }
}
