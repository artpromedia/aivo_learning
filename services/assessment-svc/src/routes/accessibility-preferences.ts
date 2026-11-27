import { FastifyInstance } from "fastify";
import { verifyJWT } from "@aivo/security";
import { aacVocabulary, languageProfiles, learnerAccessibilityPrefs, learnerSettings, learners } from "@aivo/db";
import { and, asc, eq, sql } from "drizzle-orm";
import {
  ACCESSIBILITY_DEFAULTS,
  ACCESSIBILITY_FIELDS,
  AAC_INPUT_METHODS,
  MIN_AAC_SCAN_DELAY_MS,
  MAX_AAC_SCAN_DELAY_MS,
  floorViolations,
  mergeLearnerPreferences,
  type AccessibilityProfile,
  type RequiredSupportFloor,
} from "@aivo/accessibility-contract";
import { emitAssessmentAudit } from "../lib/audit.js";

// Per-learner accessibility preferences sync. Mirrors sensory-profile.ts: a
// LEARNER may read/write their own preferences, a PARENT those of their
// learners, and ADMIN/SERVICE callers bypass the ownership check. The mobile
// app GETs on sign-in to reconcile (server wins) and POSTs on every change so
// the learner's accessibility choices follow them across devices.
//
// Required-support floor (design handoff D4): a learner may always ADD a
// support for themselves and it applies instantly, but a support an adult
// turned on is not theirs to switch off. A LEARNER patch that would turn one
// off is refused whole with 403 { error: "adult_approval_required", fields }
// and nothing is written. PARENT / ADMIN / SERVICE callers are unaffected:
// the adults who set the floor are exactly the people allowed to lower it.

type AuthClaims = {
  sub?: string;
  role?: "LEARNER" | "PARENT" | "ADMIN" | "SERVICE" | string;
  tenantId?: string;
  /** identity-svc learner tokens: the learners-row id (sub is the users.id). */
  learnerId?: string;
};

type LearnerRow = { id: string; userId: string | null; parentId: string | null; tenantId?: string | null };

/**
 * The learner themself presenting the learners-ROW id: a web PIN session
 * (apps/web signInLearner) is minted sub = learners.id with no learnerId
 * claim; identity-svc learner tokens carry it in the verified learnerId
 * claim. LEARNER role only, the learner's own tenant only.
 */
function isLearnerSessionSelf(auth: AuthClaims, learner: LearnerRow): boolean {
  if (auth.role !== "LEARNER") return false;
  if (!auth.tenantId || !learner.tenantId || auth.tenantId !== learner.tenantId) return false;
  return auth.sub === learner.id || (typeof auth.learnerId === "string" && auth.learnerId === learner.id);
}

type AuthzResult =
  | { ok: true; learner: LearnerRow }
  | { ok: false; status: 401 | 403 | 404; error: string };

async function authorizeLearnerAccess(
  db: {
    select: () => {
      from: (t: typeof learners) => {
        where: (c: unknown) => { limit: (n: number) => Promise<LearnerRow[]> };
      };
    };
  },
  auth: AuthClaims | null,
  learnerId: string,
): Promise<AuthzResult> {
  if (!auth || !auth.sub) return { ok: false, status: 401, error: "Unauthorized" };

  // Accept either the learner row id or the signed-in user's id (mobile passes
  // the user id when the learner is the signed-in user).
  let [learner] = await db.select().from(learners).where(eq(learners.id, learnerId)).limit(1);
  if (!learner) {
    [learner] = await db.select().from(learners).where(eq(learners.userId, learnerId)).limit(1);
  }
  if (!learner) return { ok: false, status: 404, error: "learner not found" };

  const role = auth.role;
  if (role === "ADMIN" || role === "SERVICE") return { ok: true, learner };
  if (role === "LEARNER" && auth.sub === learner.userId) return { ok: true, learner };
  if (isLearnerSessionSelf(auth, learner)) return { ok: true, learner };
  if (role === "PARENT" && auth.sub === learner.parentId) return { ok: true, learner };

  return { ok: false, status: 403, error: "Forbidden" };
}

/**
 * Validate + coerce an untrusted partial body into a clean partial profile.
 * Unknown keys are dropped; wrong-typed values are ignored. Returns only the
 * fields that were present and valid, so callers can merge over the stored
 * profile without resetting untouched preferences.
 */
function coercePartialProfile(body: Record<string, unknown>): Partial<AccessibilityProfile> {
  const out: Partial<AccessibilityProfile> = {};
  for (const field of ACCESSIBILITY_FIELDS) {
    if (!(field in body)) continue;
    const v = body[field];
    if (field === "aacInputMethod") {
      if (typeof v === "string" && (AAC_INPUT_METHODS as readonly string[]).includes(v)) {
        out.aacInputMethod = v as AccessibilityProfile["aacInputMethod"];
      }
    } else if (field === "aacScanDelayMs") {
      if (typeof v === "number" && Number.isFinite(v)) {
        out.aacScanDelayMs = Math.max(MIN_AAC_SCAN_DELAY_MS, Math.min(MAX_AAC_SCAN_DELAY_MS, Math.round(v)));
      }
    } else if (typeof v === "boolean") {
      (out as Record<string, unknown>)[field] = v;
    }
  }
  return out;
}

/**
 * `learner_settings.accommodations` key -> `AccessibilityProfile` field.
 *
 * family-svc's parent dashboard has always written the adult-set supports
 * into `learner_settings.accommodations` (see parent-dashboard.ts), and
 * family-svc's accommodation-change-request route reads the same store when a
 * parent approves a removal. Those keys and the accessibility-contract field
 * names are NOT the same vocabulary, so the mapping is spelled out here
 * rather than inferred:
 *
 *   readAloud          -> readAloud
 *   visualSupports     -> visualSupports
 *   breakReminders     -> breakReminders
 *   reducedAnimations  -> reducedMotion    (different name, same support)
 *   highContrast       -> highContrast
 *
 * Keys with no accessibility-contract counterpart (`simplifiedUI`,
 * `extendedTime`, `fontSize`) are deliberately absent: this route cannot
 * enforce a floor on a field it does not store. Only a mapped key whose adult
 * value is exactly `true` becomes a floor entry, so an unset or falsy
 * accommodation never restricts the learner.
 *
 * v1 scope is `learner_settings` alone. IEP-driven accommodations
 * (`iep_profiles.accommodations`) have their own authoring and approval path
 * and are intentionally NOT read here; folding them in is a separate change
 * with its own review, not a silent widening of what a learner cannot undo.
 */
const ACCESSIBILITY_FIELD_BY_SETTINGS_KEY = {
  readAloud: "readAloud",
  visualSupports: "visualSupports",
  breakReminders: "breakReminders",
  reducedAnimations: "reducedMotion",
  highContrast: "highContrast",
} as const satisfies Record<string, keyof AccessibilityProfile>;

/**
 * Derive the learner's required-support floor from the adult-set store.
 *
 * Returns an empty floor when no settings row exists or nothing mapped is
 * `true`, the common case, and the one where the learner controls
 * everything. Read failures are NOT swallowed: a floor we cannot read is a
 * floor we cannot honor, and applying the patch anyway is the exact defect
 * this function exists to prevent. The route lets the error surface like any
 * other database failure here.
 */
async function readRequiredSupportFloor(
  db: any,
  canonicalLearnerId: string,
): Promise<RequiredSupportFloor> {
  const [row] = await db
    .select({ accommodations: learnerSettings.accommodations })
    .from(learnerSettings)
    .where(eq(learnerSettings.learnerId, canonicalLearnerId))
    .limit(1);

  const floor: RequiredSupportFloor = {};
  const accommodations = row?.accommodations;
  if (!accommodations || typeof accommodations !== "object") return floor;

  const stored = accommodations as Record<string, unknown>;
  for (const [settingsKey, field] of Object.entries(ACCESSIBILITY_FIELD_BY_SETTINGS_KEY)) {
    if (stored[settingsKey] === true) floor[field] = true;
  }
  return floor;
}

export async function registerAccessibilityPreferencesRoutes(app: FastifyInstance) {
  const db = (app as any).db;

  // Upsert (partial). Body: { learnerId, ...any subset of AccessibilityProfile }.
  app.post("/api/assessments/accessibility-preferences", async (req, reply) => {
    let auth: AuthClaims | null = null;
    try {
      auth = (await verifyJWT(
        req.headers.authorization?.replace("Bearer ", "") || "",
      )) as AuthClaims;
    } catch {
      return reply.status(401).send({ error: "Unauthorized" });
    }
    if (!auth) return reply.status(401).send({ error: "Unauthorized" });

    const body = (req.body ?? {}) as Record<string, unknown>;
    const learnerId = typeof body.learnerId === "string" ? body.learnerId : undefined;
    if (!learnerId) return reply.status(400).send({ error: "learnerId required" });

    const access = await authorizeLearnerAccess(db, auth, learnerId);
    if (!access.ok) {
      return reply.status(access.status).send({ error: access.error });
    }
    const canonicalLearnerId = access.learner.id;
    const patch = coercePartialProfile(body);

    // The floor only binds the learner, so only a LEARNER caller pays for the
    // read. An adult lowering a support they set is the whole point of the
    // adult path and needs no check.
    const floor: RequiredSupportFloor =
      auth.role === "LEARNER" ? await readRequiredSupportFloor(db, canonicalLearnerId) : {};

    const refusedFields = floorViolations(patch, floor);
    if (refusedFields.length > 0) {
      // Refuse the patch WHOLE. Applying the allowed half would leave the
      // learner looking at a setup screen that half-took, with no way to tell
      // which half. Nothing is written; the stored profile is untouched.
      await emitAssessmentAudit({
        db,
        request: req,
        eventType: "ACCESSIBILITY_PREFERENCES_UPDATED",
        tenantId: null,
        learnerId: canonicalLearnerId,
        resourceId: canonicalLearnerId,
        resourceType: "accessibility_preferences",
        details: {
          action: "refused",
          fields: Object.keys(patch),
          refusedFields,
          reason: "adult_approval_required",
        },
      });
      return reply
        .status(403)
        .send({ error: "adult_approval_required", fields: refusedFields });
    }

    const [existing] = await db
      .select()
      .from(learnerAccessibilityPrefs)
      .where(eq(learnerAccessibilityPrefs.learnerId, canonicalLearnerId))
      .limit(1);

    const base: AccessibilityProfile = existing
      ? { ...ACCESSIBILITY_DEFAULTS, ...(existing.prefs as AccessibilityProfile) }
      : { ...ACCESSIBILITY_DEFAULTS };
    // Same merge semantics as before (defaults <- stored <- patch, so the
    // stored row stays a complete profile and untouched fields survive), with
    // the floor forced back on top for a learner write. The floor pass is a
    // no-op for the patch itself, which was already checked above; it matters
    // when the STORED row predates the adult turning a support on, so a
    // learner's unrelated edit heals the row instead of persisting a value the
    // adult's floor already overrides everywhere it is read.
    const next: AccessibilityProfile = mergeLearnerPreferences({
      floor,
      persistent: base,
      session: patch,
    });

    if (existing) {
      // B14: the row carries ONE optimistic-concurrency version shared with
      // the baseline access-preferences PUT; every writer bumps it so a
      // concurrent baseline write sees this change as a stale_version.
      await db
        .update(learnerAccessibilityPrefs)
        .set({ prefs: next, updatedAt: new Date(), version: sql`${learnerAccessibilityPrefs.version} + 1` })
        .where(eq(learnerAccessibilityPrefs.learnerId, canonicalLearnerId));
      await emitAssessmentAudit({
        db,
        request: req,
        eventType: "ACCESSIBILITY_PREFERENCES_UPDATED",
        tenantId: null,
        learnerId: canonicalLearnerId,
        resourceId: canonicalLearnerId,
        resourceType: "accessibility_preferences",
        details: { action: "updated", fields: Object.keys(patch) },
      });
      return { status: "updated", learnerId: canonicalLearnerId, prefs: next, version: Number(existing.version ?? 1) + 1 };
    }

    await db
      .insert(learnerAccessibilityPrefs)
      .values({ learnerId: canonicalLearnerId, prefs: next });
    await emitAssessmentAudit({
      db,
      request: req,
      eventType: "ACCESSIBILITY_PREFERENCES_UPDATED",
      tenantId: null,
      learnerId: canonicalLearnerId,
      resourceId: canonicalLearnerId,
      resourceType: "accessibility_preferences",
      details: { action: "created", fields: Object.keys(patch) },
    });
    return { status: "created", learnerId: canonicalLearnerId, prefs: next, version: 1 };
  });

  app.get("/api/assessments/accessibility-preferences/:learnerId/aac-board", async (req, reply) => {
    let auth: AuthClaims;
    try {
      auth = await verifyJWT(req.headers.authorization?.replace("Bearer ", "") || "") as AuthClaims;
    } catch {
      return reply.status(401).send({ error: "Unauthorized" });
    }
    const { learnerId } = req.params as { learnerId: string };
    const access = await authorizeLearnerAccess(db, auth, learnerId);
    if (!access.ok) return reply.status(access.status).send({ error: access.error });
    if (!auth.tenantId || auth.tenantId !== access.learner.tenantId) return reply.status(403).send({ error: "Forbidden" });
    const id = access.learner.id;
    const [language] = await db.select({ preferred: languageProfiles.preferredInstructionLanguage, primary: languageProfiles.primaryLanguage })
      .from(languageProfiles).where(eq(languageProfiles.learnerId, id)).limit(1);
    const locale = language?.preferred || language?.primary || "en";
    const words = await db.select({ id: aacVocabulary.symbolKey, label: aacVocabulary.label })
      .from(aacVocabulary).where(and(eq(aacVocabulary.learnerId, id), eq(aacVocabulary.locale, locale)))
      .orderBy(asc(aacVocabulary.gridRow), asc(aacVocabulary.gridCol), asc(aacVocabulary.symbolKey));
    const base = process.env.AAC_SYMBOL_BASE_URL?.replace(/\/$/, "");
    return reply.header("Cache-Control", "private, no-store").send({
      locale, symbols: words.map((word: { id: string; label: string }) => ({
        ...word, ...(base ? { imageUrl: `${base}/${encodeURIComponent(word.id)}.svg` } : {}),
      })),
    });
  });

  // Read. Returns { prefs: null } when nothing has been stored (client applies
  // ACCESSIBILITY_DEFAULTS), matching the sensory-profile route's shape.
  app.get("/api/assessments/accessibility-preferences/:learnerId", async (req, reply) => {
    let auth: AuthClaims | null = null;
    try {
      auth = (await verifyJWT(
        req.headers.authorization?.replace("Bearer ", "") || "",
      )) as AuthClaims;
    } catch {
      return reply.status(401).send({ error: "Unauthorized" });
    }
    if (!auth) return reply.status(401).send({ error: "Unauthorized" });

    const { learnerId } = req.params as { learnerId: string };
    const access = await authorizeLearnerAccess(db, auth, learnerId);
    if (!access.ok) {
      return reply.status(access.status).send({ error: access.error });
    }

    const [row] = await db
      .select()
      .from(learnerAccessibilityPrefs)
      .where(eq(learnerAccessibilityPrefs.learnerId, access.learner.id))
      .limit(1);

    if (!row) return reply.status(200).send({ prefs: null, version: 0 });
    return reply.status(200).send({ prefs: row.prefs as AccessibilityProfile, version: Number(row.version ?? 1) });
  });
}
