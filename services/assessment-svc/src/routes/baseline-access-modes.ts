/**
 * Baseline access-mode states + access preferences with optimistic
 * concurrency (audit B14; contract prek12-adaptive-backend/1,
 * docs/backend-prek12-adaptive-2026-11-08/contracts-b14-access-states.md).
 *
 *   GET /api/assessment/baseline/access-modes?learnerId=
 *     One typed state per mode (touch, keyboard, speech, partner, aac,
 *     readAloud) derived from server truth, the construct restrictions of the
 *     learner's bank, and the stored preferences with their version.
 *
 *   PUT /api/assessment/baseline/access-preferences
 *     Body { learnerId, expectedVersion | If-Match, responseMode?, readAloud?,
 *     microphonePermission? }. Compare-and-set on
 *     learner_accessibility_prefs.version: a mismatch is 409 stale_version
 *     { currentVersion, retryable:true } — never a silent overwrite. A
 *     responseMode whose state is not available (pending_review /
 *     unavailable / requires_permission without a "granted" attestation) is
 *     409 mode_not_available { mode, state, reason }. Every write is audited.
 *
 * Authorization. The GET is a read and is decided by `canAccessLearner`
 * (lib/learner-access.ts): the learner themself, a guardian with a seat,
 * tenant staff with a live relationship, platform admin. The PUT is a write
 * on the learner's behalf (the response mode and read-aloud choice change
 * how the learner answers the baseline, and the start route takes the same
 * choices under the run authority), so it is decided by
 * `resolveBaselineRunAuthority` (lib/baseline-run-authority.ts), like the
 * baseline run writes: the learner's own session, the primary parent or a
 * current guardian seat, a school proctor where the learner's active policy
 * permits proctoring, platform support. A teacher, therapist or caregiver
 * who can only read the learner gets the typed 403
 * `assessment_capability_denied` (their evidence goes through their own
 * instrument); a caller with no relationship gets the plain 403
 * `access_denied`. A learner id that names nothing is a 403 for everyone but
 * platform support (no existence oracle).
 *
 * ADR 0009 Rule A: nothing here is a measurement input. These are
 * presentation choices and their states.
 */
import type { FastifyInstance, FastifyReply } from "fastify";
import { eq, sql } from "drizzle-orm";
import { learnerAccessibilityPrefs, learners } from "@aivo/db";
import { ACCESSIBILITY_DEFAULTS } from "@aivo/accessibility-contract";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { verifyJWT } from "@aivo/security";
import { emitAssessmentAudit } from "../lib/audit.js";
import { canAccessLearner } from "../lib/learner-access.js";
import { resolveBaselineRunAuthority, sendRunAuthorityDenied } from "../lib/baseline-run-authority.js";
import {
  ACCESS_MODE_KEYS,
  RESPONSE_MODE_KEYS,
  responseModeAdmissible,
  UNKNOWN_MODE_VERDICT,
  type AccessModeStatus,
  type MicrophonePermissionAttestation,
  type ResponseModeKey,
  type ResponseModeVerdict,
} from "../services/baseline-access-modes.js";
import { loadAccessModeStates, loadConstructRestrictions } from "../services/baseline-access-modes-loader.js";
import { assessmentRouteLog } from "../lib/route-log.js";

export const ACCESS_MODES_CONTRACT = "baseline-access-states/1" as const;

const READ_ALOUD_VALUES = ["always", "onRequest", "off"] as const;
type ReadAloudValue = (typeof READ_ALOUD_VALUES)[number];
const MICROPHONE_ATTESTATIONS: readonly MicrophonePermissionAttestation[] = ["granted", "denied", "undetermined"];

async function authenticate(req: any, reply: FastifyReply) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) return reply.status(401).send({ error: "Unauthorized" });
  try {
    req.user = await verifyJWT(auth.slice(7));
  } catch {
    return reply.status(401).send({ error: "Invalid token" });
  }
}

async function loadLearner(db: any, learnerId: string) {
  let [learner] = await db.select().from(learners).where(eq(learners.id, learnerId)).limit(1);
  if (!learner) {
    [learner] = await db.select().from(learners).where(eq(learners.userId, learnerId)).limit(1);
  }
  return learner ?? null;
}

function learnerNotReachable(reply: FastifyReply, user: any) {
  if (String(user?.role ?? "").toUpperCase() === "PLATFORM_ADMIN") {
    return reply.status(404).send({ error: "Learner not found", code: "learner_not_found" });
  }
  return reply.status(403).send({ error: "Access denied", code: "access_denied" });
}

/** Parse `If-Match: "3"` / `W/"3"` / `3` into an integer version, or null when absent/unparseable. */
export function parseIfMatchVersion(header: string | string[] | undefined): number | null | "invalid" {
  const raw = Array.isArray(header) ? header[0] : header;
  if (raw === undefined || raw === null || raw.trim() === "") return null;
  const cleaned = raw.trim().replace(/^W\//, "").replace(/^"(.*)"$/, "$1");
  if (!/^\d+$/.test(cleaned)) return "invalid";
  return Number(cleaned);
}

export function preferencesView(row: any | null) {
  if (!row) return { preferences: null, preferencesVersion: 0 };
  const hasChoice = row.baselineResponseMode != null || row.baselineReadAloud != null;
  return {
    preferences: hasChoice
      ? {
          responseMode: (row.baselineResponseMode as ResponseModeKey | null) ?? null,
          readAloud: (row.baselineReadAloud as ReadAloudValue | null) ?? null,
          updatedAt: row.baselineAccessUpdatedAt instanceof Date ? row.baselineAccessUpdatedAt.toISOString() : (row.baselineAccessUpdatedAt ?? null),
        }
      : null,
    preferencesVersion: Number(row.version ?? 1),
  };
}

export async function registerBaselineAccessModeRoutes(app: FastifyInstance) {
  const db = (app as any).db;

  // Same kill-switch as the run routes: with adaptiveBaselineV2 explicitly
  // off the access check has nothing to configure.
  app.addHook("onRequest", async (req, reply) => {
    if (!req.url.startsWith("/api/assessment/baseline/")) return;
    if (resolveEnterpriseFlags(process.env).adaptiveBaselineV2 === false) {
      return reply.code(503).send({ error: "feature_disabled", feature: "adaptiveBaselineV2" });
    }
  });

  app.get(
    "/api/assessment/baseline/access-modes",
    {
      schema: {
        tags: ["Adaptive Baseline"],
        security: [{ bearerAuth: [] }],
        querystring: {
          type: "object",
          required: ["learnerId"],
          properties: { learnerId: { type: "string", minLength: 1 } },
        },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const user = (req as any).user;
      const { learnerId } = req.query as { learnerId: string };
      const learner = await loadLearner(db, learnerId);
      if (!learner) return learnerNotReachable(reply, user);
      if (!(await canAccessLearner(db, user, learner))) return reply.status(403).send({ error: "Access denied", code: "access_denied" });

      const [loaded, constructs, [prefsRow]] = await Promise.all([
        loadAccessModeStates(db, {
          learner,
          includeSpeech: true,
          authorization: req.headers.authorization,
          log: assessmentRouteLog.logger,
        }),
        loadConstructRestrictions(db, learner, assessmentRouteLog.logger),
        db.select().from(learnerAccessibilityPrefs).where(eq(learnerAccessibilityPrefs.learnerId, learner.id)).limit(1),
      ]);

      reply.header("cache-control", "private, no-store");
      return reply.send({
        contract: ACCESS_MODES_CONTRACT,
        learnerId: learner.id,
        modes: loaded.modes,
        constructRestrictions: constructs,
        ...preferencesView(prefsRow ?? null),
        speech: loaded.speech
          ? { language: loaded.speechLanguage, reachable: loaded.speech.reachable, configured: loaded.speech.configured, mode: loaded.speech.mode }
          : null,
        accessContextSources: loaded.accessContext.sources,
        evaluatedAt: new Date().toISOString(),
      });
    },
  );

  app.put(
    "/api/assessment/baseline/access-preferences",
    {
      schema: {
        tags: ["Adaptive Baseline"],
        security: [{ bearerAuth: [] }],
        body: {
          type: "object",
          required: ["learnerId"],
          additionalProperties: false,
          properties: {
            learnerId: { type: "string", minLength: 1 },
            expectedVersion: { type: "integer", minimum: 0 },
            responseMode: { type: "string" },
            readAloud: { type: "string" },
            microphonePermission: { type: "string" },
          },
        },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const user = (req as any).user;
      const body = req.body as {
        learnerId: string;
        expectedVersion?: number;
        responseMode?: string;
        readAloud?: string;
        microphonePermission?: string;
      };

      // Version: body.expectedVersion or If-Match; one of them is mandatory.
      const ifMatch = parseIfMatchVersion(req.headers["if-match"]);
      if (ifMatch === "invalid") return reply.status(400).send({ error: "if_match_invalid", code: "if_match_invalid" });
      const expectedVersion = typeof body.expectedVersion === "number" ? body.expectedVersion : ifMatch;
      if (expectedVersion === null || expectedVersion === undefined) {
        return reply.status(400).send({ error: "expected_version_required", code: "expected_version_required" });
      }
      if (body.expectedVersion !== undefined && ifMatch !== null && body.expectedVersion !== ifMatch) {
        return reply.status(400).send({ error: "expected_version_mismatch", code: "expected_version_mismatch" });
      }
      if (body.responseMode !== undefined && !(RESPONSE_MODE_KEYS as readonly string[]).includes(body.responseMode)) {
        return reply.status(400).send({ error: "response_mode_invalid", code: "response_mode_invalid", allowed: RESPONSE_MODE_KEYS });
      }
      if (body.readAloud !== undefined && !(READ_ALOUD_VALUES as readonly string[]).includes(body.readAloud)) {
        return reply.status(400).send({ error: "read_aloud_invalid", code: "read_aloud_invalid", allowed: READ_ALOUD_VALUES });
      }
      if (body.microphonePermission !== undefined && !(MICROPHONE_ATTESTATIONS as readonly string[]).includes(body.microphonePermission)) {
        return reply.status(400).send({ error: "microphone_permission_invalid", code: "microphone_permission_invalid", allowed: MICROPHONE_ATTESTATIONS });
      }
      if (body.responseMode === undefined && body.readAloud === undefined) {
        return reply.status(400).send({ error: "no_preference_fields", code: "no_preference_fields" });
      }

      const learner = await loadLearner(db, body.learnerId);
      if (!learner) return learnerNotReachable(reply, user);
      // A write on the learner's behalf: the run authority decides, not the
      // read rule (see the header).
      const authority = await resolveBaselineRunAuthority(db, user, learner);
      if (!authority.allow) {
        if (authority.reason === "no_authority") return reply.status(403).send({ error: "Access denied", code: "access_denied" });
        return sendRunAuthorityDenied(reply, authority);
      }

      const responseMode = body.responseMode as ResponseModeKey | undefined;
      const attestation = body.microphonePermission as MicrophonePermissionAttestation | undefined;

      // A mode that is not available cannot become the primary response
      // mode — the state decides, the client's wish does not.
      let modeStatus: AccessModeStatus | null = null;
      if (responseMode !== undefined) {
        const loaded = await loadAccessModeStates(db, {
          learner,
          includeSpeech: responseMode === "speech",
          authorization: req.headers.authorization,
          log: assessmentRouteLog.logger,
        });
        modeStatus = loaded.modes.find((m) => m.mode === responseMode) ?? null;
        const verdict: ResponseModeVerdict = modeStatus ? responseModeAdmissible(modeStatus, attestation) : UNKNOWN_MODE_VERDICT;
        if (!verdict.ok) {
          await emitAssessmentAudit({
            db,
            request: req,
            eventType: "BASELINE_ACCESS_PREFERENCES_UPDATED",
            tenantId: learner.tenantId ?? null,
            learnerId: learner.id,
            resourceId: learner.id,
            resourceType: "baseline_access_preferences",
            details: { action: "refused", reason: "mode_not_available", mode: responseMode, state: verdict.state, modeReason: verdict.reason, expectedVersion },
          });
          return reply.status(409).send({
            error: "mode_not_available",
            code: "mode_not_available",
            mode: responseMode,
            state: verdict.state,
            reason: verdict.reason,
            retryable: verdict.retryable,
            ...(verdict.recovery ? { recovery: verdict.recovery } : {}),
            ...(modeStatus ? { source: modeStatus.source } : {}),
          });
        }
      }

      const actorId = typeof user?.sub === "string" && /^[0-9a-f-]{36}$/i.test(user.sub) ? user.sub : null;
      const now = new Date();
      const outcome: { kind: "written"; row: any; previousVersion: number } | { kind: "stale"; currentVersion: number } = await db.transaction(async (tx: any) => {
        const [current] = await tx
          .select()
          .from(learnerAccessibilityPrefs)
          .where(eq(learnerAccessibilityPrefs.learnerId, learner.id))
          .for("update")
          .limit(1);
        const currentVersion: number = current ? Number(current.version ?? 1) : 0;
        if (currentVersion !== expectedVersion) return { kind: "stale" as const, currentVersion };
        if (!current) {
          const [row] = await tx
            .insert(learnerAccessibilityPrefs)
            .values({
              learnerId: learner.id,
              // The accessibility profile itself is untouched by this route;
              // a fresh row carries the contract defaults (what every client
              // applies when nothing is stored).
              prefs: { ...ACCESSIBILITY_DEFAULTS },
              version: 1,
              baselineResponseMode: responseMode ?? null,
              baselineReadAloud: (body.readAloud as ReadAloudValue | undefined) ?? null,
              baselineAccessUpdatedBy: actorId,
              baselineAccessUpdatedAt: now,
              updatedAt: now,
            })
            .returning();
          return { kind: "written" as const, row, previousVersion: 0 };
        }
        const [row] = await tx
          .update(learnerAccessibilityPrefs)
          .set({
            version: sql`${learnerAccessibilityPrefs.version} + 1`,
            ...(responseMode !== undefined ? { baselineResponseMode: responseMode } : {}),
            ...(body.readAloud !== undefined ? { baselineReadAloud: body.readAloud as ReadAloudValue } : {}),
            baselineAccessUpdatedBy: actorId,
            baselineAccessUpdatedAt: now,
            updatedAt: now,
          })
          .where(sql`${learnerAccessibilityPrefs.learnerId} = ${learner.id} AND ${learnerAccessibilityPrefs.version} = ${expectedVersion}`)
          .returning();
        if (!row) return { kind: "stale" as const, currentVersion: currentVersion + 1 };
        return { kind: "written" as const, row, previousVersion: currentVersion };
      }).catch((err: unknown) => {
        // Two first writes racing collide on the primary key: the loser is stale.
        const code = (err as { code?: string; cause?: { code?: string } })?.code ?? (err as { cause?: { code?: string } })?.cause?.code;
        if (code === "23505") return { kind: "stale" as const, currentVersion: 1 };
        throw err;
      });

      if (outcome.kind === "stale") {
        await emitAssessmentAudit({
          db,
          request: req,
          eventType: "BASELINE_ACCESS_PREFERENCES_UPDATED",
          tenantId: learner.tenantId ?? null,
          learnerId: learner.id,
          resourceId: learner.id,
          resourceType: "baseline_access_preferences",
          details: { action: "refused", reason: "stale_version", expectedVersion, currentVersion: outcome.currentVersion },
        });
        return reply.status(409).send({
          error: "stale_version",
          code: "stale_version",
          currentVersion: outcome.currentVersion,
          expectedVersion,
          retryable: true,
          recovery: { action: "reload_preferences" },
        });
      }

      await emitAssessmentAudit({
        db,
        request: req,
        eventType: "BASELINE_ACCESS_PREFERENCES_UPDATED",
        tenantId: learner.tenantId ?? null,
        learnerId: learner.id,
        resourceId: learner.id,
        resourceType: "baseline_access_preferences",
        details: {
          action: outcome.previousVersion === 0 ? "created" : "updated",
          // Who wrote it, in the run authority's terms (learner_self,
          // guardian_facilitator, school_proctor, platform_support).
          capability: authority.capability,
          previousVersion: outcome.previousVersion,
          version: Number(outcome.row.version),
          ...(responseMode !== undefined ? { responseMode, modeState: modeStatus?.state ?? null, modeSource: modeStatus?.source ?? null } : {}),
          ...(body.readAloud !== undefined ? { readAloud: body.readAloud } : {}),
          ...(attestation ? { microphonePermission: attestation } : {}),
        },
      });

      reply.header("cache-control", "private, no-store");
      reply.header("etag", `"${Number(outcome.row.version)}"`);
      return reply.send({
        contract: ACCESS_MODES_CONTRACT,
        learnerId: learner.id,
        ...preferencesView(outcome.row),
        previousVersion: outcome.previousVersion,
        ...(modeStatus ? { modeState: { mode: modeStatus.mode, state: modeStatus.state, source: modeStatus.source, ...(attestation ? { microphonePermission: attestation } : {}) } } : {}),
      });
    },
  );
}

/** Exported for the OpenAPI/contract doc and tests. */
export const ACCESS_MODE_KEYS_WIRE = ACCESS_MODE_KEYS;
