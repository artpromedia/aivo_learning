import type { FastifyReply, FastifyRequest } from "fastify";
import {
  resolveEnterpriseFlags,
  ENTERPRISE_FLAG_ENV_VARS,
  killSwitchEnvVar,
  readBooleanFromSource,
  type EnterpriseFeatureFlags,
} from "@aivo/feature-flags";

/**
 * Enterprise feature gating for integration-svc.
 *
 * The service owns two enterprise flags:
 *   - lti13   (AIVO_FEATURE_LTI_13)   — the LTI 1.3 runtime protocol legs
 *     (login / launch / deep-linking / AGS / NRPS / token / JWKS). Platform
 *     registration CRUD stays available while the flag is OFF so operators
 *     can configure an LMS before enabling the feature.
 *   - sisSync (AIVO_FEATURE_SIS_SYNC) — the SIS/connector sync-triggering
 *     routes (imports, OAuth connect flows, manual sync). Read-only
 *     status/log/catalogue routes stay readable while OFF.
 *   - edfiSedm61 (AIVO_FEATURE_EDFI_SEDM_61) — the Ed-Fi Data Standard 6.1
 *     Special Education Data Model early-access EXPORT adapter
 *     (connectors/edfi_sedm). Default OFF per tenant.
 *
 * A gated route registers `preHandler: requireFeature("lti13")` and returns
 * a uniform `409 { error: "feature_disabled", feature }` envelope when the
 * flag is off — before any handler side effects run. Flags are resolved from
 * the environment per request (they are plain env booleans, so this is just
 * a map lookup) which keeps the off→on transition restart-free in dev and
 * lets tests exercise both states in one process.
 */
export type GatedFeature =
  | "lti13"
  | "sisSync"
  // Classroom Sync (ADR 0044): master gate + staged sub-capabilities.
  | "classroomSync"
  | "classroomSyncSubmissions"
  | "classroomSyncFocus"
  | "classroomSyncNotifications"
  // IX03: LMS term/break calendar import (Canvas, Schoology).
  | "classroomSyncCalendars"
  // District Readiness Center UI/API access.
  | "districtReadinessCenter"
  // Ed-Fi SEDM 6.1 early-access export adapter (connectors/edfi_sedm).
  | "edfiSedm61";

export function isFeatureKilled(
  feature: GatedFeature,
  env: Record<string, string | undefined> = process.env as Record<string, string | undefined>,
): boolean {
  return readBooleanFromSource(env, killSwitchEnvVar(feature), false);
}

export function isFeatureEnabled(feature: GatedFeature): boolean {
  return gatedFlagValue(resolveEnterpriseFlags(process.env as Record<string, string | undefined>), feature);
}

export function gatedFlagValue(flags: EnterpriseFeatureFlags, feature: GatedFeature): boolean {
  // Explicit property reads (not flags[feature]) so the feature-flag audit
  // can statically see every flag's consumer.
  switch (feature) {
    case "lti13":
      return flags.lti13;
    case "sisSync":
      return flags.sisSync;
    case "classroomSync":
      return flags.classroomSync;
    case "classroomSyncSubmissions":
      return flags.classroomSyncSubmissions;
    case "classroomSyncFocus":
      return flags.classroomSyncFocus;
    case "classroomSyncNotifications":
      return flags.classroomSyncNotifications;
    case "classroomSyncCalendars":
      return flags.classroomSyncCalendars;
    case "districtReadinessCenter":
      return flags.districtReadinessCenter;
    case "edfiSedm61":
      return flags.edfiSedm61;
  }
}

export function requireFeature(feature: GatedFeature) {
  return async (_req: FastifyRequest, reply: FastifyReply): Promise<void> => {
    if (!isFeatureEnabled(feature)) {
      reply.code(409).send({
        error: "feature_disabled",
        feature,
        detail: `Set ${ENTERPRISE_FLAG_ENV_VARS[feature]}=true to enable this capability.`,
      });
    }
  };
}
