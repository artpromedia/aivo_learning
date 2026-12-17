/**
 * E4 — Download for later (offline-package/v1, offline-manifest/v1,
 * offline-reconcile/v1). Owner: learning-svc.
 *
 *   Catalog (content tooling service token or PLATFORM_ADMIN)
 *     POST /api/learning/offline/packages                  create immutable version
 *     GET  /api/learning/offline/packages/:packageId       authoring view
 *     POST /api/learning/offline/packages/:packageId/approve
 *     POST /api/learning/offline/packages/:packageId/recall
 *   Device (learner self, or a guardian running the learner's device)
 *     GET  /api/learning/offline/manifest-keys             Ed25519 verification keys
 *     GET  /api/learning/offline/catalog?learnerId=
 *     POST /api/learning/offline/grants
 *     GET  /api/learning/offline/grants?deviceId=          this ACCOUNT's grants on this device
 *     GET  /api/learning/offline/grants/:grantId
 *     GET  /api/learning/offline/grants/:grantId/assets/:assetId   (Range resumable)
 *     POST /api/learning/offline/grants/:grantId/ready
 *     POST /api/learning/offline/grants/:grantId/contact   reconnect BEFORE replay
 *     POST /api/learning/offline/grants/:grantId/reconcile
 *     POST /api/learning/offline/grants/:grantId/revoke
 *     POST /api/learning/offline/grants/:grantId/remove
 *
 * Supported platforms: native iOS/Android complete approved sessions with no
 * network; web exposes `limited` with its reasons (never native parity).
 * Remote revocation of a disconnected device is impossible — the device
 * learns on its next contact; until then the bounded validity policy
 * (wall-clock not_after + monotonic offline window + rollback check) limits
 * use. Assessment evidence stays pending until the existing completion
 * validator accepts it against the server-held keys of the grant's session.
 *
 * Discovery release (owner decision: no learning before discovery is
 * complete; downloading a lesson package for later IS delivering learning):
 * the catalog, a new grant (its idempotent replay included), an asset
 * download, the ready check and reconcile answer a managed learner whose
 * discovery is not approved 409 { error: "discovery_review_required",
 * state: "missing_brain" } before anything is issued, served or recorded.
 * The grant list and one grant's standing (reads), contact, revoke and
 * remove stay open: they deliver no lesson and let a device clear content.
 */
import { randomUUID } from "node:crypto";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { and, desc, eq, inArray, isNull, or } from "drizzle-orm";
import {
  learnerPlanTaskOccurrences,
  lessonSessions,
  offlinePackageAssets,
  offlinePackageGrants,
  offlinePackages,
  resolveLearnerAccess,
} from "@aivo/db";
import {
  DEFAULT_OFFLINE_VALIDITY_POLICY,
  LEARNING_EXPERIENCE_CONTRACTS,
  OFFLINE_UNAVAILABLE_INTERACTIONS,
  evaluateDeviceReadiness,
  evaluateOfflineValidity,
  type OfflineManifest,
  type OfflineValidityPolicy,
} from "@aivo/aivo-intelligence-contracts";
import {
  CLIENT_KEY_RE,
  UUID_RE,
  callerOf,
  emitExperienceEvent,
  experienceEnabledForTenant,
  featureDisabled,
  isUniqueViolation,
  refuse,
  requireLearnerRelationshipAccess,
  sha256Hex,
  timeRoute,
  type Caller,
} from "../lib/learning-experience.js";
import { emitLessonAudit } from "../lib/audit.js";
import { holdUntilDiscoveryReleased, readDiscoveryRelease } from "../services/discovery-release.js";
import { activeQuarantinesFor } from "../services/corrections/quarantine.js";
import {
  buildPackage,
  manifestAssets,
  normalizePackageInput,
  storedPackageDigest,
} from "../services/offline/catalog.js";
import { manifestSigner, publishedManifestKeys, signManifest } from "../services/offline/signing.js";
import { accountStillAuthorized, applyStanding, evaluateGrantStanding, type GrantStanding } from "../services/offline/eligibility.js";
import { reconcileOps, tallyDispositions, validateOps } from "../services/offline/reconcile.js";

const PACKAGE_BODY_LIMIT = 32 * 1024 * 1024;
const DEVICE_ID_RE = /^[A-Za-z0-9._:-]{8,128}$/;
const LIVE_GRANT_STATUSES = ["issued", "ready"];

/**
 * What each platform can honestly do offline. Native support is the
 * engineering scope; it still needs device evidence before release claims.
 */
export const OFFLINE_PLATFORM_CAPABILITIES = {
  ios: {
    support: "supported",
    offlineRestart: true,
    backgroundDownload: true,
    supportedActions: [
      "browse_catalog",
      "issue_grant",
      "download_resumable_assets",
      "verify_ready",
      "execute_offline_session",
      "offline_restart",
      "background_download",
      "contact_and_reconcile",
    ],
    reasons: [] as string[],
    verification: "pending_device_evidence",
  },
  android: {
    support: "supported",
    offlineRestart: true,
    backgroundDownload: true,
    supportedActions: [
      "browse_catalog",
      "issue_grant",
      "download_resumable_assets",
      "verify_ready",
      "execute_offline_session",
      "offline_restart",
      "background_download",
      "contact_and_reconcile",
    ],
    reasons: [] as string[],
    verification: "pending_device_evidence",
  },
  web: {
    support: "limited",
    offlineRestart: false,
    backgroundDownload: false,
    supportedActions: [
      "browse_catalog",
      "online_session_launch",
      "contact_grant_standing",
      "reconcile_queued_progress",
      "revoke_or_remove_grant",
    ],
    reasons: ["browser_storage_may_be_evicted", "no_background_download", "offline_restart_not_guaranteed", "storage_quota_varies_by_browser"],
    verification: "pending_browser_evidence",
  },
} as const;

/** sha256 of the client's stable device id; the raw id is never stored. */
export function deviceIdHash(deviceId: string): string {
  return sha256Hex(`aivo-offline-device:v1:${deviceId}`);
}

function grantPolicy(grant: { policy: unknown }): OfflineValidityPolicy {
  const p = (grant.policy ?? {}) as Partial<OfflineValidityPolicy>;
  return {
    validDays: Number(p.validDays ?? DEFAULT_OFFLINE_VALIDITY_POLICY.validDays),
    maxOfflineHours: Number(p.maxOfflineHours ?? DEFAULT_OFFLINE_VALIDITY_POLICY.maxOfflineHours),
    rollbackToleranceSeconds: Number(p.rollbackToleranceSeconds ?? DEFAULT_OFFLINE_VALIDITY_POLICY.rollbackToleranceSeconds),
  };
}

function manifestFor(grant: any, pkg: any, assetRows: any[]): Omit<OfflineManifest, "signature"> & { taskOccurrenceId?: string } {
  const assets = manifestAssets(assetRows);
  const issuedAt = new Date(grant.issuedAt).toISOString();
  return {
    contract: "offline-manifest/v1",
    grantId: grant.id,
    packageId: pkg.id,
    packageKey: pkg.packageKey,
    packageVersion: pkg.version,
    learnerId: grant.learnerId,
    accountUserId: grant.accountUserId,
    deviceIdHash: grant.deviceIdHash,
    lessonSessionId: grant.lessonSessionId,
    ...(grant.taskOccurrenceId ? { taskOccurrenceId: grant.taskOccurrenceId } : {}),
    contentVersion: grant.contentVersion,
    objectives: pkg.objectiveRefs ?? [],
    languages: pkg.languages ?? [],
    accessModes: pkg.accessModes ?? [],
    supportedInteractions: pkg.supportedInteractions ?? [],
    unavailableInteractions: [...OFFLINE_UNAVAILABLE_INTERACTIONS],
    localFeedback: pkg.localFeedback,
    assets,
    totalBytes: assets.reduce((n, a) => n + a.bytes, 0),
    issuedAt,
    notAfter: new Date(grant.notAfter).toISOString(),
    // The device's first trusted "last server time" (rollback reference).
    serverTime: issuedAt,
    policy: grantPolicy(grant),
  };
}

function assetUrls(grantId: string, assets: Array<{ assetId: string }>): Record<string, string> {
  return Object.fromEntries(assets.map((a) => [a.assetId, `/api/learning/offline/grants/${grantId}/assets/${encodeURIComponent(a.assetId)}`]));
}

async function evidenceStateOf(db: any, grant: any): Promise<"not_started" | "pending_validation" | "validated" | "saved_not_scored"> {
  const [session] = await db
    .select({ status: lessonSessions.status, sessionData: lessonSessions.sessionData })
    .from(lessonSessions)
    .where(eq(lessonSessions.id, grant.lessonSessionId))
    .limit(1);
  if (!session) return "not_started";
  if (session.status === "COMPLETED") {
    const obs = (session.sessionData as any)?.completionObservation;
    if (obs?.offline?.evidenceState === "saved_not_scored") return "saved_not_scored";
    if (obs?.offline?.evidenceState === "validated") return "validated";
    return "saved_not_scored";
  }
  return "pending_validation";
}

function grantView(grant: any, extra: Record<string, unknown> = {}) {
  return {
    grantId: grant.id,
    learnerId: grant.learnerId,
    packageId: grant.packageId,
    packageVersion: grant.packageVersion,
    lessonSessionId: grant.lessonSessionId,
    taskOccurrenceId: grant.taskOccurrenceId ?? null,
    contentVersion: grant.contentVersion,
    status: grant.status,
    issuedAt: new Date(grant.issuedAt).toISOString(),
    notAfter: new Date(grant.notAfter).toISOString(),
    readyAt: grant.readyAt ? new Date(grant.readyAt).toISOString() : null,
    lastContactAt: grant.lastContactAt ? new Date(grant.lastContactAt).toISOString() : null,
    revokeReason: grant.revokeReason ?? null,
    ...extra,
  };
}

function authoringCaller(req: FastifyRequest, reply: FastifyReply): Caller | null {
  const caller = callerOf(req);
  if (!caller) {
    refuse(reply, 401, "authentication_required", "sign in to continue");
    return null;
  }
  if ((caller.isService && caller.serviceName) || caller.role === "PLATFORM_ADMIN") return caller;
  refuse(reply, 403, "catalog_authoring_forbidden", "only content tooling or platform operators manage the package catalog");
  return null;
}

interface GrantAccess {
  grant: any;
  pkg: any;
  caller: Caller;
  /** The caller is the account the grant was issued to. */
  isAccount: boolean;
}

/**
 * Load a grant for the CURRENT caller. The issued account always reaches its
 * own grant (so a lost relationship can be answered with stop + preserve);
 * a related learner/guardian on another account gets account_mismatch where
 * `requireAccount`; anyone else learns nothing (404).
 */
async function grantForCaller(
  db: any,
  req: FastifyRequest,
  reply: FastifyReply,
  grantId: string,
  opts: { requireAccount: boolean; deviceId?: unknown; requireDevice?: boolean },
): Promise<GrantAccess | null> {
  const caller = callerOf(req);
  if (!caller) {
    refuse(reply, 401, "authentication_required", "sign in to continue");
    return null;
  }
  const notFound = () =>
    refuse(reply, 404, "grant_not_found", "this download is no longer available", {
      retryable: false,
      recovery: { action: "remove_download_preserve_work" },
    });
  if (caller.isService || !UUID_RE.test(grantId)) {
    notFound();
    return null;
  }
  const [grant] = await db.select().from(offlinePackageGrants).where(eq(offlinePackageGrants.id, grantId)).limit(1);
  if (!grant || grant.tenantId !== caller.tenantId) {
    notFound();
    return null;
  }
  const isAccount = grant.accountUserId === caller.sub;
  if (!isAccount) {
    const decision = await resolveLearnerAccess(db, {
      actorId: caller.sub,
      actorRole: caller.role.toLowerCase(),
      actorTenantId: caller.tenantId ?? undefined,
      learnerId: grant.learnerId,
    });
    const related = decision.allow && decision.relationships.some((r) => r === "self" || r === "guardian");
    if (!related) {
      notFound();
      return null;
    }
    if (opts.requireAccount) {
      refuse(reply, 403, "account_mismatch", "this download belongs to another signed-in account on the device", { retryable: false });
      return null;
    }
  }
  if (opts.requireDevice || opts.deviceId !== undefined) {
    if (typeof opts.deviceId !== "string" || !DEVICE_ID_RE.test(opts.deviceId)) {
      refuse(reply, 400, "invalid_device_id", "deviceId is required");
      return null;
    }
    if (deviceIdHash(opts.deviceId) !== grant.deviceIdHash) {
      refuse(reply, 403, "device_mismatch", "this download was issued to a different device", { retryable: false });
      return null;
    }
  }
  const [pkg] = await db.select().from(offlinePackages).where(eq(offlinePackages.id, grant.packageId)).limit(1);
  return { grant, pkg: pkg ?? null, caller, isAccount };
}

function actionsFor(standing: GrantStanding, validity: ReturnType<typeof evaluateOfflineValidity>, updateAvailable: boolean): string[] {
  if (standing.usable && validity.valid) return standing.status === "issued" ? ["continue", "finish_download"] : ["continue"];
  const actions = ["stop_activity_preserve_work"];
  if (!validity.valid && validity.reason === "clock_rollback") actions.push("correct_device_clock");
  if (standing.reasons.includes("occurrence_already_settled")) actions.push("remove_download");
  if (standing.reasons.includes("incompatible_content_version")) actions.push(updateAvailable ? "update_package" : "remove_download");
  if (standing.status === "recalled" || standing.status === "update_required") actions.push(updateAvailable ? "update_package" : "remove_download");
  else if (standing.status === "revoked" || standing.status === "removed") actions.push("remove_download");
  else if (standing.status === "expired" || (!validity.valid && (validity.reason === "expired" || validity.reason === "offline_window_exceeded")))
    actions.push("renew_download");
  return [...new Set(actions)];
}

async function newerApprovedVersion(db: any, pkg: any): Promise<boolean> {
  if (!pkg) return false;
  const rows = await db
    .select({ version: offlinePackages.version })
    .from(offlinePackages)
    .where(and(eq(offlinePackages.packageKey, pkg.packageKey), eq(offlinePackages.status, "approved")));
  return rows.some((r: any) => r.version > pkg.version);
}

function parseDate(value: unknown): Date | null {
  if (typeof value !== "string") return null;
  const t = Date.parse(value);
  return Number.isFinite(t) ? new Date(t) : null;
}

export function registerOfflinePackageRoutes(app: FastifyInstance, db: any): void {
  // ---------------------------------------------------------------- catalog
  app.post("/api/learning/offline/packages", { bodyLimit: PACKAGE_BODY_LIMIT }, async (request, reply) => {
    const caller = authoringCaller(request, reply);
    if (!caller) return;
    const parsed = normalizePackageInput(request.body);
    if (!parsed.ok) return refuse(reply, 400, "invalid_package", "the package body is invalid", { retryable: false, fields: parsed.fields });
    const input = parsed.value;
    const built = buildPackage(input);
    const [existing] = await db
      .select()
      .from(offlinePackages)
      .where(and(eq(offlinePackages.packageKey, input.packageKey), eq(offlinePackages.version, input.version)))
      .limit(1);
    if (existing) {
      const rows = await db.select().from(offlinePackageAssets).where(eq(offlinePackageAssets.packageId, existing.id));
      if (storedPackageDigest(existing, rows) !== built.bodyDigest)
        return refuse(reply, 409, "package_version_immutable", "this package version already exists with different content; publish a new version", { retryable: false });
      return reply.code(200).send({ replayed: true, package: packageView(existing, rows) });
    }
    const status = built.readiness.ready ? "draft" : "incomplete";
    let created: any;
    try {
      created = await db.transaction(async (tx: any) => {
        const [pkg] = await tx
          .insert(offlinePackages)
          .values({
            tenantId: input.tenantId,
            packageKey: input.packageKey,
            version: input.version,
            status,
            reviewStatus: input.reviewStatus,
            title: input.title,
            subjectKey: input.subjectKey,
            objectiveRefs: input.objectiveRefs,
            languages: input.languages,
            accessModes: input.accessModes,
            supportedInteractions: input.supportedInteractions,
            localFeedback: input.localFeedback,
            serverStagePlan: input.stagePlan,
            clientStagePlan: built.clientStagePlan,
            contentVersion: built.contentVersion,
            totalBytes: built.totalBytes,
            validDays: input.validDays,
            maxOfflineHours: input.maxOfflineHours,
            readinessMissing: built.readiness.missing,
          })
          .returning();
        await tx.insert(offlinePackageAssets).values(
          built.assets.map((a) => ({
            packageId: pkg.id,
            assetId: a.assetId,
            kind: a.kind,
            mime: a.mime,
            byteSize: a.bytes,
            sha256: a.sha256,
            required: a.required,
            servesAccessModes: a.servesAccessModes,
            language: a.language,
            content: a.content,
          })),
        );
        return pkg;
      });
    } catch (err) {
      if (isUniqueViolation(err)) return refuse(reply, 409, "package_version_immutable", "this package version was just created; re-read it", { retryable: true });
      throw err;
    }
    const rows = await db.select().from(offlinePackageAssets).where(eq(offlinePackageAssets.packageId, created.id));
    await emitLessonAudit({
      db,
      request,
      eventType: "OFFLINE_PACKAGE_CHANGED",
      tenantId: created.tenantId ?? "",
      learnerId: "",
      resourceType: "offline_package",
      resourceId: created.id,
      details: { action: "created", packageKey: created.packageKey, version: created.version, status, missing: built.readiness.missing.length },
    });
    return reply.code(201).send({ replayed: false, package: packageView(created, rows) });
  });

  app.get<{ Params: { packageId: string } }>("/api/learning/offline/packages/:packageId", async (request, reply) => {
    if (!authoringCaller(request, reply)) return;
    if (!UUID_RE.test(request.params.packageId)) return refuse(reply, 404, "package_not_found", "package not found");
    const [pkg] = await db.select().from(offlinePackages).where(eq(offlinePackages.id, request.params.packageId)).limit(1);
    if (!pkg) return refuse(reply, 404, "package_not_found", "package not found");
    const rows = await db.select().from(offlinePackageAssets).where(eq(offlinePackageAssets.packageId, pkg.id));
    return { package: packageView(pkg, rows) };
  });

  app.post<{ Params: { packageId: string } }>("/api/learning/offline/packages/:packageId/approve", async (request, reply) => {
    const caller = authoringCaller(request, reply);
    if (!caller) return;
    if (!UUID_RE.test(request.params.packageId)) return refuse(reply, 404, "package_not_found", "package not found");
    const [pkg] = await db.select().from(offlinePackages).where(eq(offlinePackages.id, request.params.packageId)).limit(1);
    if (!pkg) return refuse(reply, 404, "package_not_found", "package not found");
    const rows = await db.select().from(offlinePackageAssets).where(eq(offlinePackageAssets.packageId, pkg.id));
    if (pkg.status === "approved") return { replayed: true, package: packageView(pkg, rows) };
    if (pkg.status === "recalled" || pkg.status === "retired")
      return refuse(reply, 409, "package_recalled", "a recalled or retired package version cannot be approved; publish a new version", { retryable: false });
    const missing = [...((pkg.readinessMissing as string[]) ?? [])];
    if (pkg.reviewStatus !== "reviewed") missing.push("content_review");
    const quarantines = await activeQuarantinesFor(db, { contentVersion: pkg.contentVersion });
    if (quarantines.length) missing.push(`content_quarantined:${quarantines[0]!.incidentId}`);
    if (missing.length) return refuse(reply, 409, "package_incomplete", "this package cannot be approved until every declared requirement is satisfied", { retryable: false, missing });
    const approved = await db.transaction(async (tx: any) => {
      const [row] = await tx
        .update(offlinePackages)
        .set({ status: "approved", approvedAt: new Date(), approvedByUserId: UUID_RE.test(caller.sub) ? caller.sub : null, updatedAt: new Date() })
        .where(and(eq(offlinePackages.id, pkg.id), inArray(offlinePackages.status, ["draft", "incomplete"])))
        .returning();
      if (row)
        await emitExperienceEvent(tx, {
          feature: "offline",
          event: "package_approved",
          tenantId: row.tenantId,
          aggregateType: "offline_package",
          aggregateId: row.id,
          transitionKey: "approved",
          contract: LEARNING_EXPERIENCE_CONTRACTS.offlinePackage,
          categories: { subjectKey: row.subjectKey, assets: rows.length, totalBytes: row.totalBytes },
        });
      return row;
    });
    if (!approved) return refuse(reply, 409, "stale_version", "the package changed; re-read it", { retryable: true });
    await emitLessonAudit({ db, request, eventType: "OFFLINE_PACKAGE_CHANGED", tenantId: approved.tenantId ?? "", learnerId: "", resourceType: "offline_package", resourceId: approved.id, details: { action: "approved", packageKey: approved.packageKey, version: approved.version } });
    return { replayed: false, package: packageView(approved, rows) };
  });

  app.post<{ Params: { packageId: string }; Body: { reason?: unknown } }>("/api/learning/offline/packages/:packageId/recall", async (request, reply) => {
    const caller = authoringCaller(request, reply);
    if (!caller) return;
    const reason = typeof request.body?.reason === "string" ? request.body.reason.trim().slice(0, 500) : "";
    if (!reason) return refuse(reply, 400, "invalid_request", "a recall reason is required", { retryable: false });
    if (!UUID_RE.test(request.params.packageId)) return refuse(reply, 404, "package_not_found", "package not found");
    const [pkg] = await db.select().from(offlinePackages).where(eq(offlinePackages.id, request.params.packageId)).limit(1);
    if (!pkg) return refuse(reply, 404, "package_not_found", "package not found");
    if (pkg.status === "recalled") return { replayed: true, packageId: pkg.id, status: "recalled", grantsRecalled: 0 };
    const now = new Date();
    const out = await db.transaction(async (tx: any) => {
      await tx.update(offlinePackages).set({ status: "recalled", recalledAt: now, recallReason: reason, updatedAt: now }).where(eq(offlinePackages.id, pkg.id));
      const grants = await tx
        .update(offlinePackageGrants)
        .set({ status: "recalled", revokedAt: now, revokeReason: "package_recalled", updatedAt: now })
        .where(and(eq(offlinePackageGrants.packageId, pkg.id), inArray(offlinePackageGrants.status, LIVE_GRANT_STATUSES)))
        .returning({ id: offlinePackageGrants.id });
      await emitExperienceEvent(tx, {
        feature: "offline",
        event: "package_recalled",
        tenantId: pkg.tenantId,
        aggregateType: "offline_package",
        aggregateId: pkg.id,
        transitionKey: "recalled",
        contract: LEARNING_EXPERIENCE_CONTRACTS.offlinePackage,
        categories: { grantsRecalled: grants.length },
      });
      return { grantsRecalled: grants.length };
    });
    await emitLessonAudit({ db, request, eventType: "OFFLINE_PACKAGE_CHANGED", tenantId: pkg.tenantId ?? "", learnerId: "", resourceType: "offline_package", resourceId: pkg.id, details: { action: "recalled", grantsRecalled: out.grantsRecalled } });
    // Devices learn of the recall on their next contact; nothing reaches a disconnected device now.
    return { replayed: false, packageId: pkg.id, status: "recalled", grantsRecalled: out.grantsRecalled, deviceNotice: "applies_on_next_contact" };
  });

  // ----------------------------------------------------------------- device
  app.get("/api/learning/offline/manifest-keys", async (request, reply) => {
    if (!callerOf(request)) return refuse(reply, 401, "authentication_required", "sign in to continue");
    reply.header("cache-control", "private, max-age=3600");
    return { algorithm: "Ed25519", signatureFormat: "ed25519:<keyId>:<base64>", canonicalization: "sorted-keys JSON without `signature`", keys: publishedManifestKeys() };
  });

  app.get<{ Querystring: { learnerId?: string; taskOccurrenceId?: string } }>("/api/learning/offline/catalog", async (request, reply) => {
    const learnerId = String(request.query.learnerId ?? "");
    if (!(await experienceEnabledForTenant(db, request, "offlineLearningPackages", learnerId))) return featureDisabled(reply, "offline");
    const scope = await requireLearnerRelationshipAccess(db, request, reply, learnerId, ["self", "guardian"]);
    if (!scope) return;
    if (await holdUntilDiscoveryReleased(db, reply, scope.tenantId, scope.learnerId)) return;
    const requestedOccurrenceId = typeof request.query.taskOccurrenceId === "string" && request.query.taskOccurrenceId.length > 0
      ? request.query.taskOccurrenceId
      : null;
    if (requestedOccurrenceId && !UUID_RE.test(requestedOccurrenceId)) {
      return refuse(reply, 400, "invalid_request", "taskOccurrenceId must be a uuid", { retryable: false });
    }
    const activeOccurrences = await db
      .select()
      .from(learnerPlanTaskOccurrences)
      .where(
        and(
          eq(learnerPlanTaskOccurrences.tenantId, scope.tenantId),
          eq(learnerPlanTaskOccurrences.learnerId, scope.learnerId),
          ...(requestedOccurrenceId
            ? [eq(learnerPlanTaskOccurrences.id, requestedOccurrenceId)]
            : [inArray(learnerPlanTaskOccurrences.state, ["ready", "in-progress", "pending-validation"])]),
        ),
      )
      .limit(100);
    if (requestedOccurrenceId && activeOccurrences.length === 0) {
      return refuse(reply, 404, "occurrence_not_found", "planned task occurrence not found", { retryable: false });
    }
    const eligibleOccurrences = activeOccurrences.filter((o: any) =>
      ["ready", "in-progress", "pending-validation"].includes(o.state),
    );
    const rows = await db
      .select({
        id: offlinePackages.id,
        packageKey: offlinePackages.packageKey,
        version: offlinePackages.version,
        title: offlinePackages.title,
        subjectKey: offlinePackages.subjectKey,
        objectiveRefs: offlinePackages.objectiveRefs,
        languages: offlinePackages.languages,
        accessModes: offlinePackages.accessModes,
        supportedInteractions: offlinePackages.supportedInteractions,
        localFeedback: offlinePackages.localFeedback,
        totalBytes: offlinePackages.totalBytes,
        validDays: offlinePackages.validDays,
        maxOfflineHours: offlinePackages.maxOfflineHours,
        contentVersion: offlinePackages.contentVersion,
      })
      .from(offlinePackages)
      .where(and(eq(offlinePackages.status, "approved"), or(isNull(offlinePackages.tenantId), eq(offlinePackages.tenantId, scope.tenantId))))
      .orderBy(desc(offlinePackages.updatedAt))
      .limit(100);
    const packages = [];
    for (const p of rows) {
      if ((await activeQuarantinesFor(db, { contentVersion: p.contentVersion })).length) continue;
      const pkgRefs = ((p.objectiveRefs ?? []) as Array<{ ref?: unknown }>)
        .map((r) => (typeof r.ref === "string" ? r.ref : null))
        .filter((r): r is string => r !== null);
      const matchingTaskOccurrenceIds = eligibleOccurrences
        .filter((occ: any) => {
          if (occ.contentVersion && occ.contentVersion !== p.contentVersion) return false;
          if (occ.objectiveId || occ.graphSkillId) {
            return (
              (typeof occ.objectiveId === "string" && pkgRefs.includes(occ.objectiveId)) ||
              (typeof occ.graphSkillId === "string" && pkgRefs.includes(occ.graphSkillId))
            );
          }
          return true;
        })
        .map((occ: any) => occ.id as string);
      if (requestedOccurrenceId && !matchingTaskOccurrenceIds.includes(requestedOccurrenceId)) continue;
      packages.push({
        packageId: p.id,
        packageKey: p.packageKey,
        version: p.version,
        contentVersion: p.contentVersion,
        title: p.title,
        subjectKey: p.subjectKey,
        objectives: p.objectiveRefs,
        languages: p.languages,
        accessModes: p.accessModes,
        totalBytes: p.totalBytes,
        worksOffline: p.supportedInteractions,
        notAvailableOffline: [...OFFLINE_UNAVAILABLE_INTERACTIONS],
        localFeedback: p.localFeedback,
        validity: { validDays: p.validDays, maxOfflineHours: p.maxOfflineHours },
        matchingTaskOccurrenceIds,
      });
    }
    return {
      contract: LEARNING_EXPERIENCE_CONTRACTS.offlinePackage,
      learnerId: scope.learnerId,
      ...(requestedOccurrenceId ? { taskOccurrenceId: requestedOccurrenceId } : {}),
      asOf: new Date().toISOString(),
      packages,
      platforms: OFFLINE_PLATFORM_CAPABILITIES,
      limits: { revocation: "applies_on_next_contact", remoteErasure: "not_possible_while_disconnected", scoring: "server_validation_on_reconnect" },
    };
  });

  app.post<{ Body: Record<string, unknown> }>("/api/learning/offline/grants", async (request, reply) => {
    const done = timeRoute("offline", "grant_issue");
    try {
      const b = request.body ?? {};
      if (!(await experienceEnabledForTenant(db, request, "offlineLearningPackages", String(b.learnerId ?? "")))) return featureDisabled(reply, "offline");
      const scope = await requireLearnerRelationshipAccess(db, request, reply, String(b.learnerId ?? ""), ["self", "guardian"]);
      if (!scope) return;
      // Discovery release, before the idempotent replay and any grant.
      if (await holdUntilDiscoveryReleased(db, reply, scope.tenantId, scope.learnerId)) return;
      if (typeof b.clientRequestId !== "string" || !CLIENT_KEY_RE.test(b.clientRequestId)) return refuse(reply, 400, "invalid_request", "clientRequestId is required", { retryable: false });
      if (typeof b.packageId !== "string" || !UUID_RE.test(b.packageId)) return refuse(reply, 400, "invalid_request", "packageId must be a uuid", { retryable: false });
      if (typeof b.deviceId !== "string" || !DEVICE_ID_RE.test(b.deviceId)) return refuse(reply, 400, "invalid_device_id", "deviceId is required", { retryable: false });
      if (b.platform !== "ios" && b.platform !== "android" && b.platform !== "web") return refuse(reply, 400, "invalid_request", "platform must be ios, android or web", { retryable: false });
      if (b.freeBytes !== undefined && (!Number.isInteger(b.freeBytes) || (b.freeBytes as number) < 0)) return refuse(reply, 400, "invalid_request", "freeBytes must be a non-negative integer", { retryable: false });
      const taskOccurrenceId = b.taskOccurrenceId === undefined || b.taskOccurrenceId === null ? null : String(b.taskOccurrenceId);
      if (taskOccurrenceId !== null && !UUID_RE.test(taskOccurrenceId)) {
        return refuse(reply, 400, "invalid_request", "taskOccurrenceId must be a uuid", { retryable: false });
      }
      const caller = scope.caller;
      const devHash = deviceIdHash(b.deviceId);

      const replayOf = async (grant: any) => {
        const [pkg] = await db.select().from(offlinePackages).where(eq(offlinePackages.id, grant.packageId)).limit(1);
        const rows = await db.select().from(offlinePackageAssets).where(eq(offlinePackageAssets.packageId, grant.packageId));
        const signer = manifestSigner();
        if (!signer) return refuse(reply, 503, "manifest_signing_unavailable", "downloads are temporarily unavailable", { retryable: true });
        const manifest = manifestFor(grant, pkg, rows);
        return reply.code(200).send({
          replayed: true,
          grant: grantView(grant),
          manifest: { ...manifest, signature: signManifest(manifest as unknown as Record<string, unknown>, signer) },
          assetUrls: assetUrls(grant.id, manifest.assets),
          platform: OFFLINE_PLATFORM_CAPABILITIES[b.platform as "ios" | "android" | "web"],
        });
      };

      const [prior] = await db
        .select()
        .from(offlinePackageGrants)
        .where(
          and(
            eq(offlinePackageGrants.tenantId, scope.tenantId),
            eq(offlinePackageGrants.learnerId, scope.learnerId),
            eq(offlinePackageGrants.deviceIdHash, devHash),
            eq(offlinePackageGrants.clientRequestId, b.clientRequestId),
          ),
        )
        .limit(1);
      if (prior) {
        if (
          prior.packageId !== b.packageId ||
          prior.accountUserId !== caller.sub ||
          (taskOccurrenceId !== null && (prior.taskOccurrenceId ?? null) !== taskOccurrenceId)
        )
          return refuse(reply, 409, "idempotency_key_conflict", "this request id was used for a different download", { retryable: false });
        return replayOf(prior);
      }

      const [pkg] = await db.select().from(offlinePackages).where(eq(offlinePackages.id, b.packageId)).limit(1);
      if (!pkg || (pkg.tenantId && pkg.tenantId !== scope.tenantId)) return refuse(reply, 404, "package_not_found", "package not found", { retryable: false });
      if (pkg.status === "recalled" || pkg.status === "retired") return refuse(reply, 409, "package_recalled", "this lesson is no longer available to download", { retryable: false });
      if (pkg.status !== "approved") return refuse(reply, 409, "package_not_approved", "this lesson is not ready to download yet", { retryable: false });
      const quarantines = await activeQuarantinesFor(db, { contentVersion: pkg.contentVersion });
      if (quarantines.length) return refuse(reply, 409, "package_recalled", "this lesson is being corrected and cannot be downloaded right now", { retryable: false, incidentId: quarantines[0]!.incidentId });
      if (b.freeBytes !== undefined && (b.freeBytes as number) < pkg.totalBytes)
        return refuse(reply, 409, "storage_insufficient", "there is not enough space on this device for this download", { retryable: false, requiredBytes: pkg.totalBytes, freeBytes: b.freeBytes });

      if (taskOccurrenceId !== null) {
        const [occ] = await db
          .select()
          .from(learnerPlanTaskOccurrences)
          .where(
            and(
              eq(learnerPlanTaskOccurrences.id, taskOccurrenceId),
              eq(learnerPlanTaskOccurrences.tenantId, scope.tenantId),
              eq(learnerPlanTaskOccurrences.learnerId, scope.learnerId),
            ),
          )
          .limit(1);
        if (!occ) return refuse(reply, 404, "occurrence_not_found", "planned task occurrence not found", { retryable: false });
        if (occ.state === "completed") return refuse(reply, 409, "occurrence_already_settled", "this planned task is already completed", { retryable: false });
        if (occ.state === "unavailable") return refuse(reply, 409, "occurrence_unavailable", "this planned task cannot be downloaded offline", { retryable: false });
        const pkgRefs = ((pkg.objectiveRefs ?? []) as Array<{ ref?: unknown }>)
          .map((r) => (typeof r.ref === "string" ? r.ref : null))
          .filter((r): r is string => r !== null);
        if (occ.objectiveId || occ.graphSkillId) {
          const matchesObjective =
            (typeof occ.objectiveId === "string" && pkgRefs.includes(occ.objectiveId)) ||
            (typeof occ.graphSkillId === "string" && pkgRefs.includes(occ.graphSkillId));
          if (!matchesObjective) {
            return refuse(reply, 409, "occurrence_package_mismatch", "this package does not teach the planned task objective", {
              retryable: false,
              objectiveId: occ.objectiveId ?? null,
              graphSkillId: occ.graphSkillId ?? null,
            });
          }
        }
        if (occ.contentVersion && occ.contentVersion !== pkg.contentVersion) {
          return refuse(reply, 409, "incompatible_content_version", "this package version does not match the planned task content version", {
            retryable: false,
            expectedContentVersion: occ.contentVersion,
            packageContentVersion: pkg.contentVersion,
          });
        }
      }

      const [live] = await db
        .select()
        .from(offlinePackageGrants)
        .where(
          and(
            eq(offlinePackageGrants.learnerId, scope.learnerId),
            eq(offlinePackageGrants.accountUserId, caller.sub),
            eq(offlinePackageGrants.deviceIdHash, devHash),
            eq(offlinePackageGrants.packageId, pkg.id),
            inArray(offlinePackageGrants.status, LIVE_GRANT_STATUSES),
          ),
        )
        .limit(1);
      if (live) {
        if (taskOccurrenceId !== null && (live.taskOccurrenceId ?? null) !== taskOccurrenceId) {
          return refuse(reply, 409, "live_grant_conflict", "an active download for this package on this device is bound to a different task", {
            retryable: false,
            existingGrantId: live.id,
          });
        }
        return replayOf(live);
      }

      const signer = manifestSigner();
      if (!signer) return refuse(reply, 503, "manifest_signing_unavailable", "downloads are temporarily unavailable", { retryable: true });
      const rows = await db.select().from(offlinePackageAssets).where(eq(offlinePackageAssets.packageId, pkg.id));
      const now = new Date();
      const policy: OfflineValidityPolicy = {
        validDays: pkg.validDays,
        maxOfflineHours: pkg.maxOfflineHours,
        rollbackToleranceSeconds: DEFAULT_OFFLINE_VALIDITY_POLICY.rollbackToleranceSeconds,
      };
      const draft = {
        id: randomUUID(),
        tenantId: scope.tenantId,
        learnerId: scope.learnerId,
        accountUserId: caller.sub,
        deviceIdHash: devHash,
        packageId: pkg.id,
        packageVersion: pkg.version,
        lessonSessionId: randomUUID(),
        ...(taskOccurrenceId ? { taskOccurrenceId } : {}),
        contentVersion: pkg.contentVersion,
        status: "issued",
        issuedAt: now,
        notAfter: new Date(now.getTime() + pkg.validDays * 86_400_000),
        policy,
        lastContactAt: now,
        clientRequestId: b.clientRequestId,
      };
      const manifest = manifestFor(draft, pkg, rows);
      const signature = signManifest(manifest as unknown as Record<string, unknown>, signer);
      let grant: any;
      try {
        grant = await db.transaction(async (tx: any) => {
          let lockedOcc: any = null;
          if (taskOccurrenceId) {
            [lockedOcc] = await tx
              .select()
              .from(learnerPlanTaskOccurrences)
              .where(
                and(
                  eq(learnerPlanTaskOccurrences.id, taskOccurrenceId),
                  eq(learnerPlanTaskOccurrences.tenantId, scope.tenantId),
                  eq(learnerPlanTaskOccurrences.learnerId, scope.learnerId),
                ),
              )
              .for("update");
            if (!lockedOcc) {
              throw Object.assign(new Error("occurrence_not_found"), { statusCode: 404, code: "occurrence_not_found" });
            }
            if (lockedOcc.state === "completed") {
              throw Object.assign(new Error("occurrence_already_settled"), { statusCode: 409, code: "occurrence_already_settled" });
            }
          }
          // A managed learner's session must carry the approved discovery
          // revision and brain the release gate names; the
          // discovery_session_release trigger refuses it otherwise. Read in
          // this transaction so it is the release the trigger checks.
          const release = await readDiscoveryRelease(tx, scope.tenantId, scope.learnerId);
          // The SERVER-SERVED session the offline work completes through:
          // keyed beats stay here; the device holds the redacted plan.
          await tx.insert(lessonSessions).values({
            id: draft.lessonSessionId,
            tenantId: scope.tenantId,
            learnerId: scope.learnerId,
            tutorSku: "offline_package",
            subject: pkg.subjectKey,
            status: "CONTENT_READY",
            deliveryMode: "offline_package",
            contentSource: "authored",
            curriculumObjectiveIds: ((pkg.objectiveRefs ?? []) as Array<{ ref: string }>).map((o) => o.ref),
            startedAt: now,
            ...(release.managed
              ? { profileRevisionId: release.active_revision_id, brainStateId: release.brain_id }
              : {}),
            sessionData: {
              stagePlan: pkg.serverStagePlan,
              ...(taskOccurrenceId ? { taskOccurrenceId } : {}),
              offlinePackage: {
                grantId: draft.id,
                packageId: pkg.id,
                packageKey: pkg.packageKey,
                version: pkg.version,
                contentVersion: pkg.contentVersion,
                platform: b.platform as string,
                ...(taskOccurrenceId ? { taskOccurrenceId } : {}),
              },
            },
          });
          const [row] = await tx.insert(offlinePackageGrants).values({ ...draft, manifestSignature: signature }).returning();
          if (taskOccurrenceId && lockedOcc) {
            await tx
              .update(learnerPlanTaskOccurrences)
              .set({
                offlineGrantId: row.id,
                contentVersion: lockedOcc.contentVersion ?? pkg.contentVersion,
                updatedAt: now,
              })
              .where(eq(learnerPlanTaskOccurrences.id, taskOccurrenceId));
          }
          await emitExperienceEvent(tx, {
            feature: "offline",
            event: "grant_issued",
            tenantId: scope.tenantId,
            aggregateType: "offline_grant",
            aggregateId: row.id,
            transitionKey: "issued",
            contract: LEARNING_EXPERIENCE_CONTRACTS.offlinePackage,
            categories: { platform: b.platform as string, totalBytes: pkg.totalBytes, accountKind: caller.role === "LEARNER" ? "learner" : "adult" },
          });
          return row;
        });
      } catch (err: any) {
        if (err?.code === "occurrence_already_settled") {
          return refuse(reply, 409, "occurrence_already_settled", "this planned task is already completed", { retryable: false });
        }
        if (err?.code === "occurrence_not_found") {
          return refuse(reply, 404, "occurrence_not_found", "planned task occurrence not found", { retryable: false });
        }
        if (isUniqueViolation(err)) {
          const [raced] = await db
            .select()
            .from(offlinePackageGrants)
            .where(
              and(
                eq(offlinePackageGrants.learnerId, scope.learnerId),
                eq(offlinePackageGrants.accountUserId, caller.sub),
                eq(offlinePackageGrants.deviceIdHash, devHash),
                eq(offlinePackageGrants.packageId, pkg.id),
                inArray(offlinePackageGrants.status, LIVE_GRANT_STATUSES),
              ),
            )
            .limit(1);
          if (raced) return replayOf(raced);
        }
        throw err;
      }
      await emitLessonAudit({
        db,
        request,
        eventType: "OFFLINE_GRANT_ISSUED",
        tenantId: scope.tenantId,
        learnerId: scope.learnerId,
        sessionId: grant.lessonSessionId,
        resourceType: "offline_grant",
        resourceId: grant.id,
        details: { packageId: pkg.id, packageVersion: pkg.version, platform: b.platform, relationship: scope.relationship, ...(taskOccurrenceId ? { taskOccurrenceId } : {}) },
      });
      return reply.code(201).send({
        replayed: false,
        grant: grantView(grant),
        manifest: { ...manifest, signature },
        assetUrls: assetUrls(grant.id, manifest.assets),
        platform: OFFLINE_PLATFORM_CAPABILITIES[b.platform as "ios" | "android" | "web"],
      });
    } finally {
      done();
    }
  });

  app.get<{ Querystring: { deviceId?: string } }>("/api/learning/offline/grants", async (request, reply) => {
    const caller = callerOf(request);
    if (!caller) return refuse(reply, 401, "authentication_required", "sign in to continue");
    if (caller.isService || !caller.tenantId) return refuse(reply, 403, "service_caller_not_allowed", "this route needs a user");
    const deviceId = request.query.deviceId;
    if (typeof deviceId !== "string" || !DEVICE_ID_RE.test(deviceId)) return refuse(reply, 400, "invalid_device_id", "deviceId is required");
    // Account isolation: ONLY the calling account's grants on this device.
    const rows = await db
      .select()
      .from(offlinePackageGrants)
      .where(
        and(
          eq(offlinePackageGrants.tenantId, caller.tenantId),
          eq(offlinePackageGrants.accountUserId, caller.sub),
          eq(offlinePackageGrants.deviceIdHash, deviceIdHash(deviceId)),
        ),
      )
      .orderBy(desc(offlinePackageGrants.createdAt))
      .limit(100);
    return { contract: LEARNING_EXPERIENCE_CONTRACTS.offlinePackage, grants: rows.map((g: any) => grantView(g, { contactRequired: true })), serverTime: new Date().toISOString() };
  });

  app.get<{ Params: { grantId: string } }>("/api/learning/offline/grants/:grantId", async (request, reply) => {
    const access = await grantForCaller(db, request, reply, request.params.grantId, { requireAccount: false });
    if (!access) return;
    const standing = await evaluateGrantStanding(db, access.grant, access.pkg);
    return {
      contract: LEARNING_EXPERIENCE_CONTRACTS.offlinePackage,
      grant: grantView(access.grant, { evidenceState: await evidenceStateOf(db, access.grant) }),
      standing: { status: standing.status, usable: standing.usable, reasons: standing.reasons },
      serverTime: new Date().toISOString(),
    };
  });

  app.get<{ Params: { grantId: string; assetId: string } }>("/api/learning/offline/grants/:grantId/assets/:assetId", async (request, reply) => {
    const headerDevice = request.headers["x-aivo-device-id"];
    const access = await grantForCaller(db, request, reply, request.params.grantId, {
      requireAccount: true,
      ...(typeof headerDevice === "string" ? { deviceId: headerDevice } : {}),
    });
    if (!access) return;
    if (await holdUntilDiscoveryReleased(db, reply, access.grant.tenantId, access.grant.learnerId)) return;
    const standing = await evaluateGrantStanding(db, access.grant, access.pkg);
    if (standing.status !== access.grant.status) await applyStanding(db, access.grant, standing);
    if (!standing.usable)
      return refuse(reply, 409, standing.status === "expired" ? "grant_expired" : "grant_revoked", "this download can no longer be fetched", {
        retryable: false,
        status: standing.status,
        reasons: standing.reasons,
      });
    const [asset] = await db
      .select()
      .from(offlinePackageAssets)
      .where(and(eq(offlinePackageAssets.packageId, access.grant.packageId), eq(offlinePackageAssets.assetId, request.params.assetId)))
      .limit(1);
    if (!asset) return refuse(reply, 404, "asset_not_found", "asset not found");
    const bytes: Buffer = Buffer.isBuffer(asset.content) ? asset.content : Buffer.from(asset.content);
    reply.header("cache-control", "private, no-store");
    reply.header("x-content-type-options", "nosniff");
    reply.header("referrer-policy", "no-referrer");
    reply.header("accept-ranges", "bytes");
    reply.header("x-content-sha256", asset.sha256);
    const range = request.headers.range;
    if (typeof range === "string" && range.length) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
      const size = bytes.length;
      const start = m && m[1] !== "" ? Number(m[1]) : m && m[2] !== "" ? Math.max(0, size - Number(m[2])) : NaN;
      const end = m && m[1] !== "" && m[2] !== "" ? Math.min(size - 1, Number(m[2])) : size - 1;
      if (!m || !Number.isInteger(start) || start < 0 || start >= size || end < start) {
        reply.header("content-range", `bytes */${size}`);
        return refuse(reply, 416, "range_not_satisfiable", "requested range is outside the asset", { retryable: false });
      }
      reply.header("content-range", `bytes ${start}-${end}/${size}`);
      return reply.code(206).type(asset.mime).send(bytes.subarray(start, end + 1));
    }
    return reply.code(200).type(asset.mime).send(bytes);
  });

  app.post<{ Params: { grantId: string }; Body: Record<string, unknown> }>("/api/learning/offline/grants/:grantId/ready", async (request, reply) => {
    const b = request.body ?? {};
    const access = await grantForCaller(db, request, reply, request.params.grantId, { requireAccount: true, deviceId: b.deviceId, requireDevice: true });
    if (!access) return;
    if (await holdUntilDiscoveryReleased(db, reply, access.grant.tenantId, access.grant.learnerId)) return;
    const { grant } = access;
    if (!Array.isArray(b.verified) || b.verified.length > 100) return refuse(reply, 400, "invalid_request", "verified must list the assets checked on the device", { retryable: false });
    const verified = (b.verified as unknown[])
      .map((v) => v as { assetId?: unknown; sha256?: unknown; bytes?: unknown })
      .filter((v) => typeof v.assetId === "string" && typeof v.sha256 === "string" && Number.isInteger(v.bytes))
      .map((v) => ({ assetId: v.assetId as string, sha256: (v.sha256 as string).toLowerCase(), bytes: v.bytes as number }));
    const freeBytes = Number.isInteger(b.freeBytes) && (b.freeBytes as number) >= 0 ? (b.freeBytes as number) : null;
    const standing = await evaluateGrantStanding(db, grant, access.pkg);
    if (!standing.usable) {
      await applyStanding(db, grant, standing);
      return refuse(reply, 409, standing.status === "expired" ? "grant_expired" : "grant_revoked", "this download is no longer valid", { retryable: false, status: standing.status, reasons: standing.reasons });
    }
    const rows = await db.select().from(offlinePackageAssets).where(eq(offlinePackageAssets.packageId, grant.packageId));
    const [sessionRow] = await db
      .select({ sessionData: lessonSessions.sessionData })
      .from(lessonSessions)
      .where(eq(lessonSessions.id, grant.lessonSessionId))
      .limit(1);
    const grantPlatform =
      typeof b.platform === "string"
        ? b.platform
        : (((sessionRow?.sessionData ?? {}) as { offlinePackage?: { platform?: string } }).offlinePackage?.platform ?? null);
    const readiness = evaluateDeviceReadiness({ manifestAssets: manifestAssets(rows), verified, freeBytes });
    const missingPermissions: string[] = [];
    if (grantPlatform === "web") {
      missingPermissions.push("native_offline_storage");
    }
    if (b.permissionsGranted === false) {
      missingPermissions.push("device_offline_storage");
    }
    if (b.permissions && typeof b.permissions === "object" && !Array.isArray(b.permissions)) {
      const perms = b.permissions as Record<string, unknown>;
      if (perms.storageGranted === false) missingPermissions.push("persistent_storage");
      if (perms.offlineExecutionGranted === false) missingPermissions.push("offline_execution");
      if (perms.audioPlaybackGranted === false && rows.some((r: any) => r.kind === "audio" && r.required)) {
        missingPermissions.push("audio_playback");
      }
    }
    const now = new Date();
    if (!readiness.ready || missingPermissions.length > 0) {
      await db
        .update(offlinePackageGrants)
        .set({
          assetVerification: {
            verifiedAt: now.toISOString(),
            ...readiness,
            ...(missingPermissions.length ? { missingPermissions } : {}),
          },
          lastContactAt: now,
          updatedAt: now,
        })
        .where(eq(offlinePackageGrants.id, grant.id));
      const actions: string[] = [];
      if (grantPlatform === "web") actions.push("use_online_session");
      else {
        if (!readiness.ready) actions.push("resume_download");
        if (missingPermissions.length > 0) actions.push("grant_device_permissions");
      }
      // A package NEVER shows Ready until every declared asset AND permission requirement is satisfied.
      return {
        ready: false,
        status: grant.status === "ready" ? "ready" : "issued",
        missing: readiness.missing,
        mismatched: readiness.mismatched,
        ...(missingPermissions.length ? { missingPermissions } : {}),
        ...(grantPlatform === "web" ? { platform: OFFLINE_PLATFORM_CAPABILITIES.web } : {}),
        storage: readiness.storage,
        actions,
      };
    }
    if (grant.status === "ready") return { ready: true, status: "ready", replayed: true, missing: [], mismatched: [], storage: readiness.storage };
    await db.transaction(async (tx: any) => {
      await tx
        .update(offlinePackageGrants)
        .set({ status: "ready", readyAt: now, assetVerification: { verifiedAt: now.toISOString(), ...readiness }, lastContactAt: now, updatedAt: now, version: (grant.version ?? 1) + 1 })
        .where(and(eq(offlinePackageGrants.id, grant.id), eq(offlinePackageGrants.status, "issued")));
      await emitExperienceEvent(tx, {
        feature: "offline",
        event: "grant_ready",
        tenantId: grant.tenantId,
        aggregateType: "offline_grant",
        aggregateId: grant.id,
        transitionKey: "ready",
        contract: LEARNING_EXPERIENCE_CONTRACTS.offlinePackage,
        categories: { assets: rows.length },
      });
    });
    return { ready: true, status: "ready", replayed: false, missing: [], mismatched: [], storage: readiness.storage };
  });

  app.post<{ Params: { grantId: string }; Body: Record<string, unknown> }>("/api/learning/offline/grants/:grantId/contact", async (request, reply) => {
    const done = timeRoute("offline", "contact");
    try {
      const b = request.body ?? {};
      const access = await grantForCaller(db, request, reply, request.params.grantId, { requireAccount: true, deviceId: b.deviceId, requireDevice: true });
      if (!access) return;
      const { grant, pkg } = access;
      const now = new Date();
      const standing = await evaluateGrantStanding(db, grant, pkg, now);
      await applyStanding(db, grant, standing, now);
      const deviceNow = parseDate(b.deviceNow) ?? now;
      const lastServerTime = parseDate(b.lastServerTime) ?? new Date(grant.lastContactAt ?? grant.issuedAt);
      const monotonic = Number.isInteger(b.monotonicElapsedSinceContactMs) && (b.monotonicElapsedSinceContactMs as number) >= 0 ? (b.monotonicElapsedSinceContactMs as number) : 0;
      // How the device's offline period looks under the policy (rollback,
      // continuous-offline window, wall-clock expiry), using its own report.
      const offlineValidity = evaluateOfflineValidity({
        grantStatus: standing.status,
        notAfter: new Date(grant.notAfter),
        lastServerTime,
        deviceNow,
        monotonicElapsedSinceContactMs: monotonic,
        policy: grantPolicy(grant),
      });
      const actions = actionsFor(standing, offlineValidity, await newerApprovedVersion(db, pkg));
      return {
        contract: LEARNING_EXPERIENCE_CONTRACTS.offlineReconcile,
        grantId: grant.id,
        taskOccurrenceId: grant.taskOccurrenceId ?? null,
        status: standing.status,
        usable: standing.usable,
        reasons: standing.reasons,
        validity: offlineValidity,
        actions,
        evidenceState: await evidenceStateOf(db, grant),
        notAfter: new Date(grant.notAfter).toISOString(),
        serverTime: now.toISOString(),
      };
    } finally {
      done();
    }
  });

  app.post<{ Params: { grantId: string }; Body: Record<string, unknown> }>("/api/learning/offline/grants/:grantId/reconcile", async (request, reply) => {
    const done = timeRoute("offline", "reconcile");
    try {
      const b = request.body ?? {};
      const access = await grantForCaller(db, request, reply, request.params.grantId, { requireAccount: true, deviceId: b.deviceId, requireDevice: true });
      if (!access) return;
      // Discovery release, before any offline evidence is accepted or replayed.
      if (await holdUntilDiscoveryReleased(db, reply, access.grant.tenantId, access.grant.learnerId)) return;
      const parsed = validateOps(b.ops);
      if (!parsed.ok) return refuse(reply, parsed.status, parsed.code, parsed.message, { retryable: false });
      const { grant, pkg, caller } = access;
      const now = new Date();
      const standing = await evaluateGrantStanding(db, grant, pkg, now);
      await applyStanding(db, grant, standing, now);
      const accountAuthorized = !standing.reasons.includes("account_relationship_ended") && (await accountStillAuthorized(db, grant));
      const { results, newOpIds } = await reconcileOps(db, {
        grant: { ...grant, status: standing.status },
        standing,
        accountAuthorized,
        actorUserId: caller.sub,
        authorKind: caller.role === "LEARNER" ? "learner" : "adult",
        deviceId: b.deviceId as string,
        ops: parsed.ops,
      });
      if (
        grant.taskOccurrenceId &&
        standing.usable &&
        accountAuthorized &&
        results.some(
          (r) =>
            !r.replayed &&
            r.disposition === "accepted" &&
            (r.kind === "progress" || r.kind === "completion_ready"),
        )
      ) {
        await db
          .update(learnerPlanTaskOccurrences)
          .set({ state: "pending-validation", offlineGrantId: grant.id, updatedAt: now })
          .where(
            and(
              eq(learnerPlanTaskOccurrences.id, grant.taskOccurrenceId),
              eq(learnerPlanTaskOccurrences.tenantId, grant.tenantId),
              eq(learnerPlanTaskOccurrences.learnerId, grant.learnerId),
              inArray(learnerPlanTaskOccurrences.state, ["ready", "in-progress"]),
            ),
          );
      }
      const counts = tallyDispositions(results);
      if (newOpIds.length) {
        await emitExperienceEvent(db, {
          feature: "offline",
          event: "reconciled",
          tenantId: grant.tenantId,
          aggregateType: "offline_grant",
          aggregateId: grant.id,
          transitionKey: sha256Hex([...newOpIds].sort().join("\n")),
          contract: LEARNING_EXPERIENCE_CONTRACTS.offlineReconcile,
          categories: { ops: newOpIds.length, ...Object.fromEntries(Object.entries(counts).map(([k, v]) => [`n_${k}`, v])), usable: standing.usable },
        });
        await emitLessonAudit({
          db,
          request,
          eventType: "OFFLINE_RECONCILED",
          tenantId: grant.tenantId,
          learnerId: grant.learnerId,
          sessionId: grant.lessonSessionId,
          resourceType: "offline_grant",
          resourceId: grant.id,
          details: { newOps: newOpIds.length, counts, status: standing.status, ...(grant.taskOccurrenceId ? { taskOccurrenceId: grant.taskOccurrenceId } : {}) },
        });
      }
      return {
        contract: LEARNING_EXPERIENCE_CONTRACTS.offlineReconcile,
        grantId: grant.id,
        taskOccurrenceId: grant.taskOccurrenceId ?? null,
        status: standing.status,
        usable: standing.usable,
        reasons: standing.reasons,
        results,
        counts,
        evidenceState: await evidenceStateOf(db, grant),
        serverTime: now.toISOString(),
      };
    } finally {
      done();
    }
  });

  app.post<{ Params: { grantId: string }; Body: Record<string, unknown> }>("/api/learning/offline/grants/:grantId/revoke", async (request, reply) => {
    const access = await grantForCaller(db, request, reply, request.params.grantId, { requireAccount: false });
    if (!access) return;
    const { grant } = access;
    if (!LIVE_GRANT_STATUSES.includes(grant.status) && grant.status !== "expired" && grant.status !== "update_required")
      return { replayed: true, grant: grantView(grant) };
    const now = new Date();
    const updated = await db.transaction(async (tx: any) => {
      const [row] = await tx
        .update(offlinePackageGrants)
        .set({ status: "revoked", revokedAt: now, revokeReason: "revoked_by_user", updatedAt: now, version: (grant.version ?? 1) + 1 })
        .where(and(eq(offlinePackageGrants.id, grant.id), eq(offlinePackageGrants.status, grant.status)))
        .returning();
      if (row)
        await emitExperienceEvent(tx, {
          feature: "offline",
          event: "grant_revoked",
          tenantId: grant.tenantId,
          aggregateType: "offline_grant",
          aggregateId: grant.id,
          transitionKey: "revoked",
          contract: LEARNING_EXPERIENCE_CONTRACTS.offlinePackage,
          categories: { by: access.caller.role === "LEARNER" ? "learner" : "adult" },
        });
      return row;
    });
    if (!updated) return refuse(reply, 409, "stale_version", "the download changed; re-read it", { retryable: true });
    await emitLessonAudit({ db, request, eventType: "OFFLINE_GRANT_REVOKED", tenantId: grant.tenantId, learnerId: grant.learnerId, resourceType: "offline_grant", resourceId: grant.id, details: { reason: "revoked_by_user" } });
    return { replayed: false, grant: grantView(updated), deviceNotice: "applies_on_next_contact" };
  });

  app.post<{ Params: { grantId: string }; Body: Record<string, unknown> }>("/api/learning/offline/grants/:grantId/remove", async (request, reply) => {
    const b = request.body ?? {};
    const access = await grantForCaller(db, request, reply, request.params.grantId, { requireAccount: true, deviceId: b.deviceId, requireDevice: true });
    if (!access) return;
    const { grant } = access;
    if (grant.status === "removed") return { replayed: true, grant: grantView(grant) };
    const now = new Date();
    const [row] = await db
      .update(offlinePackageGrants)
      .set({ status: "removed", updatedAt: now, lastContactAt: now, version: (grant.version ?? 1) + 1 })
      .where(and(eq(offlinePackageGrants.id, grant.id), eq(offlinePackageGrants.status, grant.status)))
      .returning();
    if (!row) return refuse(reply, 409, "stale_version", "the download changed; re-read it", { retryable: true });
    // Queued work is NOT discarded by removal: reconcile still accepts it.
    return { replayed: false, grant: grantView(row) };
  });
}

function packageView(pkg: any, assetRows: any[]) {
  const assets = manifestAssets(assetRows);
  return {
    packageId: pkg.id,
    tenantId: pkg.tenantId ?? null,
    packageKey: pkg.packageKey,
    version: pkg.version,
    status: pkg.status,
    reviewStatus: pkg.reviewStatus,
    title: pkg.title,
    subjectKey: pkg.subjectKey,
    objectives: pkg.objectiveRefs,
    languages: pkg.languages,
    accessModes: pkg.accessModes,
    supportedInteractions: pkg.supportedInteractions,
    localFeedback: pkg.localFeedback,
    contentVersion: pkg.contentVersion,
    assets,
    totalBytes: pkg.totalBytes,
    validity: { validDays: pkg.validDays, maxOfflineHours: pkg.maxOfflineHours },
    readinessMissing: pkg.readinessMissing ?? [],
    approvedAt: pkg.approvedAt ? new Date(pkg.approvedAt).toISOString() : null,
    recalledAt: pkg.recalledAt ? new Date(pkg.recalledAt).toISOString() : null,
  };
}
