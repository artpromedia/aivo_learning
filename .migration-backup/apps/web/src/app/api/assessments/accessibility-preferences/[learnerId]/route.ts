/**
 * Accessibility preferences (D4): GET/POST
 * /api/assessments/accessibility-preferences/:learnerId.
 *
 * The in-process mirror of assessment-svc's accessibility-preferences routes,
 * reached by the client's dual transport (lib/api/learner-preferences.ts) when
 * that service is unconfigured or unreachable: the self-contained PGlite
 * topology, local dev, hermetic e2e. Same contract, same merge, different
 * store, exactly like the mission / response-method / quiz-session mirrors.
 * (The static "accessibility-preferences" segment wins over the sibling
 * /api/assessments/[learnerId] route, so this mirrors the service path shape.)
 *
 * GET answers `{ prefs }` with the COMPLETE stored profile, or `{ prefs: null }`
 * when nothing was ever stored; the caller applies ACCESSIBILITY_DEFAULTS to a
 * null so "nothing stored" and "everything off" stay distinguishable. POST is
 * a MERGE (defaults <- stored <- patch, the complete profile persisted), the
 * same semantics as the service, which is what makes the client's offline
 * outbox replay idempotent.
 *
 * REQUIRED-SUPPORT FLOOR. assessment-svc derives the learner's floor from the
 * adult-set store (family-svc `learner_settings.accommodations`, a map of
 * support -> true written by the parent dashboard) and refuses a LEARNER patch
 * that would switch a floored support off with
 * `403 { error: "adult_approval_required", fields }`, writing nothing. The
 * web-local topology has NO adult-set accommodations store to derive a floor
 * from: there is no learner_settings mirror here, and the closest local data
 * (brain_states.accommodations, a string list distilled from assessment
 * evidence) is neither adult-set toggles nor the contract's field vocabulary.
 * So {@link readLocalRequiredSupportFloor} honestly returns an EMPTY floor,
 * and a learner switch-off passes through. The authoritative floor enforcement
 * lives in assessment-svc; this mirror preserves the contract shape and the
 * 403 { error: "adult_approval_required", fields } behavior below, so wherever
 * a local floor source lands the refusal is already wired.
 *
 * Scope: F-15. A learner reads and writes only their own profile
 * (cross-learner calls 404 so existence stays hidden); adults need the
 * existing relationship check (assertCanReadLearner: guardian / caseload /
 * tenant admin), exactly like /api/learner/mission. Adults are never bound by
 * the floor: the adults who set a floor are exactly the people allowed to
 * lower it, matching the service.
 */
import { z } from "zod";
import { NextResponse } from "next/server";
import { authorize, fail, guard, ok } from "@/server/core/http";
import type { Actor } from "@/server/core/rbac";
import { appendAudit } from "@/server/core/audit";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import type { Db } from "@/server/db/client";
import { assertCanReadLearner } from "@/server/core/scope";
import { and, eq } from "drizzle-orm";
import {
  ACCESSIBILITY_DEFAULTS,
  floorViolations,
  mergeLearnerPreferences,
  type AccessibilityProfile,
  type RequiredSupportFloor,
} from "@aivo/accessibility-contract";
import { AccessibilityPatchSchema } from "@aivo/accessibility-contract/schema";
import { webLearnerAccessibilityPrefs } from "@/server/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * The service's POST carries the learner id in the BODY (the path has none);
 * the mirror carries it in the path. The client sends ONE body to both
 * transports, so the body keeps `learnerId` and this route requires it to
 * match the path: a mismatch is a malformed request, never a second target.
 */
const Body = AccessibilityPatchSchema.extend({ learnerId: z.string().min(1) }).strict();

/**
 * The learner's required-support floor, from the web-local topology.
 *
 * There is no adult-set accommodations store in the web-local schema (see the
 * file header), so the floor is empty and this function says so rather than
 * inventing one from data that means something else. It stays a function, on
 * the same seam the service uses, so a future local adult store changes ONLY
 * this body and the 403 below starts refusing for real.
 */
async function readLocalRequiredSupportFloor(
  _db: Db,
  _tenantId: string,
  _learnerId: string,
): Promise<RequiredSupportFloor> {
  return {};
}

/** Stored JSON -> a partial profile. Shaped by the writer below; fail-closed. */
function storedPrefs(value: unknown): Partial<AccessibilityProfile> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as Partial<AccessibilityProfile>;
}

/**
 * The F-15 learner scope both handlers share: a learner touches only their own
 * profile (a cross-learner call 404s so existence stays hidden); every other
 * role needs the relationship check the sibling learner routes use
 * (guardian / caseload / tenant admin via assertCanReadLearner).
 */
async function scopedToLearner(db: Db, actor: Actor, learnerId: string): Promise<NextResponse | null> {
  if (actor.role === "learner") {
    if (actor.id !== learnerId) return fail("NOT_FOUND", "Learner not found", 404);
    return null;
  }
  if (!(await assertCanReadLearner(db, actor, learnerId))) {
    return fail("NOT_FOUND", "Learner not found", 404);
  }
  return null;
}

export async function GET(_req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("learn:participate");
    if (auth instanceof NextResponse) return auth;
    const { learnerId } = await params;
    const db = await getDb();
    const denied = await scopedToLearner(db, auth.actor, learnerId);
    if (denied) return denied;

    const [row] = await db
      .select()
      .from(webLearnerAccessibilityPrefs)
      .where(
        and(
          eq(webLearnerAccessibilityPrefs.tenantId, auth.actor.tenantId),
          eq(webLearnerAccessibilityPrefs.learnerId, learnerId),
        ),
      );

    // No row = nothing stored yet; the caller applies the contract defaults.
    // Never materialized here, so "nothing stored" stays distinguishable.
    if (!row) return ok({ prefs: null });
    return ok({ prefs: storedPrefs(row.prefs) });
  });
}

export async function POST(req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("learn:participate");
    if (auth instanceof NextResponse) return auth;
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const { learnerId: bodyLearnerId, ...patch } = parsed.data;

    const { learnerId } = await params;
    if (bodyLearnerId !== learnerId) {
      return fail("VALIDATION", "learnerId in the body must match the path", 400);
    }

    const db = await getDb();
    const denied = await scopedToLearner(db, auth.actor, learnerId);
    if (denied) return denied;

    // The floor only binds the learner; adults lowering a support they set is
    // the whole point of the adult path. Empty on this topology (file header),
    // but the refusal stays wired for any floor source that lands here.
    const floor: RequiredSupportFloor =
      auth.actor.role === "learner"
        ? await readLocalRequiredSupportFloor(db, auth.actor.tenantId, learnerId)
        : {};
    const refusedFields = floorViolations(patch, floor);
    if (refusedFields.length > 0) {
      // Refuse the patch WHOLE, exactly like the service: applying the allowed
      // half would leave a setup screen that half-took. Nothing is written.
      return NextResponse.json(
        { error: "adult_approval_required", fields: refusedFields },
        { status: 403 },
      );
    }

    const [existing] = await db
      .select()
      .from(webLearnerAccessibilityPrefs)
      .where(
        and(
          eq(webLearnerAccessibilityPrefs.tenantId, auth.actor.tenantId),
          eq(webLearnerAccessibilityPrefs.learnerId, learnerId),
        ),
      );

    // Same merge semantics as the service: defaults <- stored <- patch, the
    // complete profile persisted, so untouched fields survive and the stored
    // row can never be a fragment. The (empty) floor rides through the shared
    // merge helper so the two implementations cannot drift.
    const base: AccessibilityProfile = existing
      ? { ...ACCESSIBILITY_DEFAULTS, ...storedPrefs(existing.prefs) }
      : { ...ACCESSIBILITY_DEFAULTS };
    const next: AccessibilityProfile = mergeLearnerPreferences({
      floor,
      persistent: base,
      session: patch,
    });

    const now = new Date();
    await db
      .insert(webLearnerAccessibilityPrefs)
      .values({
        tenantId: auth.actor.tenantId,
        learnerId,
        prefs: next,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [webLearnerAccessibilityPrefs.tenantId, webLearnerAccessibilityPrefs.learnerId],
        set: { prefs: next, updatedAt: now },
      });

    // FERPA: every child-record mutation is audited, same convention as the
    // quiz-session ledger. Field NAMES only (a closed contract vocabulary);
    // the chosen values are the learner's own business.
    await appendAudit(db, {
      tenantId: auth.actor.tenantId,
      actorId: auth.actor.id,
      actorRole: auth.actor.role,
      action: "accessibility_prefs_saved",
      resource: `learner/${learnerId}/accessibility-preferences`,
      subjectId: learnerId,
      outcome: "OK",
      details: { action: existing ? "updated" : "created", fields: Object.keys(patch) },
    });

    return ok({ status: existing ? "updated" : "created", learnerId, prefs: next });
  });
}
