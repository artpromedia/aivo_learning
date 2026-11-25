import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { platformConfig, type createDb } from "@aivo/db";
import { retiredStaffAlias, withAuditedFlagInventory } from "../lib/legacy-staff-boundary.js";
import { desc } from "drizzle-orm";
import {
  ENTERPRISE_FLAG_META,
  type FlagMeta,
  type FlagRiskBand,
  killSwitchEnvVar,
  readBooleanFromSource,
  resolveEnterpriseFlags,
} from "@aivo/feature-flags";

type FlagSnapshot = Pick<FlagMeta, "key" | "envVar" | "label" | "description" | "surface" | "riskBand" | "defaultValue"> & {
  active: boolean;
}

interface SprintFlagMeta {
  key: string;
  envVar: string;
  label: string;
  description: string;
  surface: FlagMeta["surface"];
  riskBand: FlagRiskBand;
  defaultValue: boolean;
}

const SPRINT_PIPELINE_FLAGS: SprintFlagMeta[] = [
  {
    key: "curriculumGrounding",
    envVar: "AIVO_FEATURE_CURRICULUM_GROUNDING",
    label: "Curriculum grounding (Sprint 1)",
    description:
      "ai-svc calls curriculum-svc for district-scoped skill anchors before generating a baseline. Off → free-form prompt only.",
    surface: "ai",
    riskBand: "low",
    defaultValue: false,
  },
];

const TRUTHY = new Set(["1", "true", "yes", "on"]);

function envFlagActive(env: Record<string, string | undefined>, name: string): boolean {
  return TRUTHY.has(String(env[name] ?? "").trim().toLowerCase());
}

/** Latest persisted platform config object (or empty). */
async function latestConfig(db: any): Promise<Record<string, any>> {
  const rows = await db.select().from(platformConfig).orderBy(desc(platformConfig.createdAt)).limit(1);
  return rows.length > 0 && rows[0].config ? (rows[0].config as Record<string, any>) : {};
}

function readOverrides(config: Record<string, any>): Record<string, boolean> {
  const value = config.featureFlagOverrides;
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, boolean] => typeof entry[1] === "boolean"));
}

type FlagStore = ReturnType<typeof createDb>;

export async function auditedFlagInventory(request: FastifyRequest, reply: FastifyReply) {
  const { flagInventoryDb } = request.server as FastifyInstance & { flagInventoryDb: FlagStore };
  return withAuditedFlagInventory(flagInventoryDb, request, reply, async tx => {
    const env = (process.env ?? {}) as Record<string, string | undefined>;
    const resolved = resolveEnterpriseFlags(env);
    const overrides = readOverrides(await latestConfig(tx));

    const enterprise: FlagSnapshot[] = Object.values(ENTERPRISE_FLAG_META).map((meta) => ({
      key: meta.key, envVar: meta.envVar, label: meta.label, description: meta.description,
      surface: meta.surface, riskBand: meta.riskBand, defaultValue: meta.defaultValue,
      // Kill wins over EVERYTHING, an ON override included — the console
      // must report the enforced state, or an operator mid-incident sees
      // "active" on a feature the kill env has already stopped.
      active: readBooleanFromSource(env, killSwitchEnvVar(meta.key), false)
        ? false
        : (overrides[meta.key] ?? resolved[meta.key]),
    }));

    const sprintPipeline = SPRINT_PIPELINE_FLAGS.map((meta) => ({
      key: meta.key, envVar: meta.envVar, label: meta.label, description: meta.description,
      surface: meta.surface, riskBand: meta.riskBand, defaultValue: meta.defaultValue,
      active: overrides[meta.key] ?? envFlagActive(env, meta.envVar),
    }));

    // `rows`: the flat list the console grid pages over.
    return { flags: { enterprise, sprintPipeline }, rows: [...enterprise, ...sprintPipeline] };
  });
}

export function registerFeatureFlagRoutes(app: FastifyInstance, db: FlagStore): void {
  app.decorate("flagInventoryDb", db);
  app.get("/api/admin-svc/feature-flags",
    { schema: { tags: ["feature-flags"], security: [{ bearerAuth: [] }] } }, auditedFlagInventory);

  // Legacy PATCH cannot bind the independent approval to a reviewed digest and revision.
  app.patch("/api/admin-svc/feature-flags/:key", retiredStaffAlias);
}
