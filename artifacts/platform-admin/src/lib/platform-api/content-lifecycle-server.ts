import "server-only";
import { getTranslations } from "next-intl/server";
import { svcJsonMeta } from "./server";
import { adaptContentPacks, type ContentPackFacts } from "./content-lifecycle";
import type { OverviewSourceResult } from "./types";
import {
  adaptContentDetail,
  adaptContentWorkflow,
  type ContentDetail,
  type ContentWorkflow,
} from "./content-lifecycle-workflow";
import type { D05Read } from "./d05-read-state";

export async function readContentDetail(
  packId: string,
): Promise<D05Read<ContentDetail>> {
  const readAt = new Date().toISOString();
  try {
    const response = await svcJsonMeta(
      "admin",
      `/api/admin/content-cms/packs/${encodeURIComponent(packId)}`,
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
    const data = await adaptContentDetail(response.body);
    if (data.id !== packId) throw new Error("pack_scope_mismatch");
    return { state: "ok", data, readAt };
  } catch {
    return { state: "unavailable", data: null, readAt };
  }
}
export async function readContentWorkflow(
  packId: string,
): Promise<D05Read<ContentWorkflow>> {
  const readAt = new Date().toISOString();
  try {
    const response = await svcJsonMeta(
      "admin",
      `/api/admin/content-cms/packs/${encodeURIComponent(packId)}/workflow`,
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
      data: adaptContentWorkflow(response.body, packId),
      readAt,
    };
  } catch {
    return { state: "unavailable", data: null, readAt };
  }
}

export async function readContentLifecycleSource(): Promise<
  OverviewSourceResult<ContentPackFacts[]>
> {
  const provenance = {
    source: "admin-svc · /content-cms/packs",
    readAt: new Date().toISOString(),
  };
  const result = await svcJsonMeta("admin", "/api/admin/content-cms/packs");
  if (!result.ok)
    return {
      ...provenance,
      data: null,
      state:
        result.reason === "forbidden"
          ? "permission_limited"
          : result.reason === "unconfigured"
            ? "not_configured"
            : "unavailable",
      reasonCode: result.reason,
    };
  try {
    const packs = adaptContentPacks(result.body);
    const t = await getTranslations("paA.content");
    const recorded = (value: string) => value === "Not recorded" ? t("notRecorded") : value;
    const data = packs.map(pack => ({
      ...pack,
      version: recorded(pack.version),
      subject: recorded(pack.subject),
      gradeBand: recorded(pack.gradeBand),
      updatedAt: pack.updatedAt === "Not recorded" ? t("unavailable") : pack.updatedAt,
    }));
    return { ...provenance, state: data.length ? "ok" : "empty", data };
  } catch {
    return {
      ...provenance,
      state: "unavailable",
      data: null,
      reasonCode: "invalid_response",
    };
  }
}
