/**
 * Classroom Sync — truthful capability negotiation.
 *
 * A capability is ACTIVE only when ALL of these hold:
 *   1. the adapter genuinely implements the method (implementedCapabilities);
 *   2. the connection's stored grant covers the required scopes;
 *   3. tenant policy (sync mode + feature flags) allows it;
 *   4. the provider capability probe succeeds;
 *   5. the connection is healthy (not error/disconnected/reauth).
 *
 * Anything else resolves to the honest lesser state. The static connector
 * catalog is only allowed to advertise what `implementedCapabilities()`
 * returns — GRADE_WRITEBACK and SUBMISSION_WRITE are NOT implemented for any
 * instructional provider today and always resolve NOT_SUPPORTED (LTI AGS
 * grade write-back is a separate LTI capability, untouched by this module).
 */
import {
  INSTRUCTIONAL_CAPABILITIES,
  type CapabilityState,
  type CapabilityStatus,
  type ConnectorContext,
  type InstructionalCapability,
  type InstructionalConnector,
  type InstructionalSyncMode,
} from "./contract.js";
import { isFeatureEnabled } from "../lib/feature-gate.js";
import { resolveTenantSyncFlags, type TenantSyncFlags } from "../lib/tenant-feature-gate.js";

export { resolveTenantSyncFlags, type TenantSyncFlags };

/** Capabilities each sync mode permits (policy dimension #3). */
const MODE_ALLOWS: Record<InstructionalSyncMode, ReadonlySet<InstructionalCapability>> = {
  roster: new Set<InstructionalCapability>([]),
  classwork: new Set<InstructionalCapability>([
    "COURSE_DISCOVERY",
    "TOPIC_SYNC",
    "CLASSWORK_READ",
    "MATERIAL_READ",
    "CHANGE_NOTIFICATIONS",
    "SOURCE_LAUNCH_LINK",
    "CALENDAR_READ",
  ]),
  classwork_submissions: new Set<InstructionalCapability>([
    "COURSE_DISCOVERY",
    "TOPIC_SYNC",
    "CLASSWORK_READ",
    "MATERIAL_READ",
    "SUBMISSION_READ",
    "CHANGE_NOTIFICATIONS",
    "SOURCE_LAUNCH_LINK",
    "CALENDAR_READ",
  ]),
};

export function resolveSyncMode(config: Record<string, unknown> | null | undefined): InstructionalSyncMode {
  const mode = (config as { syncMode?: string } | null | undefined)?.syncMode;
  if (mode === "classwork" || mode === "classwork_submissions") return mode;
  return "roster";
}

/** Parse the granted OAuth scope string(s) off stored credentials. */
export function grantedScopes(credentials: Record<string, unknown> | null | undefined): Set<string> {
  const raw = (credentials as { scope?: unknown } | null | undefined)?.scope;
  if (typeof raw === "string") {
    return new Set(raw.split(/[\s,]+/).filter(Boolean));
  }
  if (Array.isArray(raw)) {
    return new Set(raw.filter((s): s is string => typeof s === "string"));
  }
  return new Set();
}

export interface ResolveCapabilitiesInput {
  connector: InstructionalConnector;
  ctx: ConnectorContext;
  /** integration_connections.status */
  connectionStatus: string;
  /**
   * Probe result — pass `null` to skip the live probe (list views); the
   * resolver then reports the grant/policy truth without the DEGRADED check.
   */
  probe: { ok: boolean; reason?: string } | null;
  /**
   * IX03 / D-29: the tenant's EFFECTIVE flags (kill > district override >
   * env) from resolveTenantSyncFlags / the tenant gate. Absent → the env
   * flags, exactly as before (unit suites and list views).
   */
  flags?: Partial<
    Pick<
      TenantSyncFlags,
      | "classroomSync"
      | "classroomSyncSubmissions"
      | "classroomSyncCalendars"
      | "classroomSyncNotifications"
    >
  >;
}

/** Resolve every instructional capability to its truthful state. */
export function resolveCapabilities(input: ResolveCapabilitiesInput): CapabilityState[] {
  const { connector, ctx, connectionStatus, probe } = input;
  const implemented = new Set(connector.implementedCapabilities());
  const scopes = grantedScopes(ctx.credentials);
  const mode = resolveSyncMode(ctx.config);
  const modeAllows = MODE_ALLOWS[mode];
  const featureOn = input.flags?.classroomSync ?? isFeatureEnabled("classroomSync");
  const submissionFeatureOn = input.flags?.classroomSyncSubmissions ?? isFeatureEnabled("classroomSyncSubmissions");
  const calendarFeatureOn = input.flags?.classroomSyncCalendars ?? isFeatureEnabled("classroomSyncCalendars");
  const notificationFeatureOn =
    input.flags?.classroomSyncNotifications ?? isFeatureEnabled("classroomSyncNotifications");
  const connectionHealthy = connectionStatus === "active" || connectionStatus === "authorized" || connectionStatus === "syncing";
  const reauthNeeded = connectionStatus === "error" || connectionStatus === "disconnected";

  return INSTRUCTIONAL_CAPABILITIES.map((capability): CapabilityState => {
    // 1 — implementation truth beats everything: an unimplemented capability
    // is NOT_SUPPORTED regardless of grants or wishes, and never gets a CTA.
    if (!implemented.has(capability)) {
      return { capability, status: "NOT_SUPPORTED" };
    }

    // 3 — tenant policy: platform feature flags, then the district's mode.
    if (!featureOn) {
      return { capability, status: "DISABLED_BY_POLICY", reason: "feature_flag_off" };
    }
    if (capability === "SUBMISSION_READ" && !submissionFeatureOn) {
      return { capability, status: "DISABLED_BY_POLICY", reason: "submission_read_flag_off" };
    }
    if (capability === "CALENDAR_READ" && !calendarFeatureOn) {
      return { capability, status: "DISABLED_BY_POLICY", reason: "calendar_import_flag_off" };
    }
    if (capability === "CHANGE_NOTIFICATIONS" && !notificationFeatureOn) {
      return { capability, status: "DISABLED_BY_POLICY", reason: "notifications_flag_off" };
    }
    if (!modeAllows.has(capability)) {
      return { capability, status: "DISABLED_BY_POLICY", reason: `mode_${mode}` };
    }

    // 2 — grant coverage.
    const needed = connector.requiredScopes(capability);
    const missing = needed.filter((s) => !scopes.has(s));
    if (missing.length > 0) {
      return { capability, status: "NOT_GRANTED", reason: "missing_scopes", missingScopes: missing };
    }

    // 5 — connection health.
    if (reauthNeeded) {
      return { capability, status: "REAUTH_REQUIRED", reason: `connection_${connectionStatus}` };
    }
    if (!connectionHealthy) {
      return { capability, status: "DEGRADED", reason: `connection_${connectionStatus}` };
    }

    // 4 — live probe (when one was run).
    if (probe && !probe.ok) {
      return { capability, status: "DEGRADED", reason: probe.reason ?? "probe_failed" };
    }

    return { capability, status: "ACTIVE" };
  });
}

/** True when a capability state permits using the capability right now. */
export function isUsable(states: CapabilityState[], capability: InstructionalCapability): boolean {
  return states.some((s) => s.capability === capability && s.status === "ACTIVE");
}

/**
 * Catalog-level (unconnected) capability claims for a provider: everything
 * the adapter implements, reported as supported-but-not-yet-granted. Used by
 * the provider catalog so marketing copy can never outrun the code.
 */
export function catalogCapabilities(connector: InstructionalConnector): CapabilityState[] {
  const implemented = new Set(connector.implementedCapabilities());
  return INSTRUCTIONAL_CAPABILITIES.map((capability): CapabilityState =>
    implemented.has(capability)
      ? { capability, status: "NOT_GRANTED", reason: "not_connected" }
      : { capability, status: "NOT_SUPPORTED" },
  );
}

export type { CapabilityState, CapabilityStatus };
