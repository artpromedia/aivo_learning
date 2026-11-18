/**
 * Accessibility preferences (D4 & G6): GET/POST
 * /api/assessments/accessibility-preferences/:learnerId.
 *
 * Enhancements for G6:
 *   - Enforces adult-governed required-support floor derived from IEP &
 *     approved brain accommodations (keys only — clinical notes never read or
 *     emitted on learner responses); learners attempting to disable a floored
 *     support receive `403 { error: "adult_approval_required", fields }`.
 *   - Supports optimistic concurrency via `If-Match` / `x-expected-version`
 *     (`409 CONFLICT` on stale version) and increments `version` on update.
 *   - Sets `Cache-Control: private, no-store` so shared-device switches never
 *     leak or reuse another learner's preference projection.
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
import * as s from "@/server/db/schema";
import { newestBrainState } from "@/server/services/brain/governing";
import {
  deriveAdultSupportFloor,
  readLocalIepAccommodationNames,
} from "@/server/services/adaptive-plan/learnerDeliveryPrefs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = AccessibilityPatchSchema.extend({ learnerId: z.string().min(1) }).strict();

async function readLocalRequiredSupportFloor(
  db: Db,
  tenantId: string,
  learnerId: string,
): Promise<RequiredSupportFloor> {
  const [brainRow, iepAccommodationNames] = await Promise.all([
    newestBrainState(db, tenantId, learnerId),
    readLocalIepAccommodationNames(db, tenantId, learnerId),
  ]);
  if (!brainRow && iepAccommodationNames.length === 0) return {};
  return deriveAdultSupportFloor(
    brainRow?.accommodations,
    iepAccommodationNames,
    brainRow?.sensoryProfile,
  );
}

function storedPrefs(value: unknown): Partial<AccessibilityProfile> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as Partial<AccessibilityProfile>;
}

function parseExpectedVersion(req: Request): number | "invalid" | null {
  const raw = req.headers.get("if-match") ?? req.headers.get("x-expected-version");
  if (!raw) return null;
  const cleaned = raw.trim().replace(/^W\//i, "").replace(/^"|"$/g, "");
  if (!/^\d+$/.test(cleaned)) return "invalid";
  return Number.parseInt(cleaned, 10);
}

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
      .select({
        prefs: s.webLearnerAccessibilityPrefs.prefs,
        version: s.webLearnerAccessibilityPrefs.version,
      })
      .from(s.webLearnerAccessibilityPrefs)
      .where(
        and(
          eq(s.webLearnerAccessibilityPrefs.tenantId, auth.actor.tenantId),
          eq(s.webLearnerAccessibilityPrefs.learnerId, learnerId),
        ),
      );

    const res = !row
      ? ok({ prefs: null, version: 0 })
      : ok({ prefs: storedPrefs(row.prefs), version: row.version });
    res.headers.set("Cache-Control", "private, no-store, max-age=0");
    res.headers.set("ETag", `"${row?.version ?? 0}"`);
    return res;
  });
}

export async function POST(req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("learn:participate");
    if (auth instanceof NextResponse) return auth;

    const expectedVersion = parseExpectedVersion(req);
    if (expectedVersion === "invalid") {
      return fail("VALIDATION", "Invalid If-Match / x-expected-version header", 400);
    }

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

    const floor: RequiredSupportFloor =
      auth.actor.role === "learner"
        ? await readLocalRequiredSupportFloor(db, auth.actor.tenantId, learnerId)
        : {};
    const refusedFields = floorViolations(patch, floor);
    if (refusedFields.length > 0) {
      return NextResponse.json(
        { error: "adult_approval_required", fields: refusedFields },
        { status: 403 },
      );
    }

    const [existing] = await db
      .select({
        prefs: s.webLearnerAccessibilityPrefs.prefs,
        version: s.webLearnerAccessibilityPrefs.version,
      })
      .from(s.webLearnerAccessibilityPrefs)
      .where(
        and(
          eq(s.webLearnerAccessibilityPrefs.tenantId, auth.actor.tenantId),
          eq(s.webLearnerAccessibilityPrefs.learnerId, learnerId),
        ),
      );

    const currentVersion = existing?.version ?? 0;
    if (expectedVersion !== null && expectedVersion !== currentVersion) {
      return fail(
        "VERSION_CONFLICT",
        "Preferences were updated from another session; refresh and retry",
        409,
      );
    }

    const base: AccessibilityProfile = existing
      ? { ...ACCESSIBILITY_DEFAULTS, ...storedPrefs(existing.prefs) }
      : { ...ACCESSIBILITY_DEFAULTS };
    const next: AccessibilityProfile = mergeLearnerPreferences({
      floor,
      persistent: base,
      session: patch,
    });

    const nextVersion = existing ? existing.version + 1 : 1;
    const now = new Date();
    await db
      .insert(s.webLearnerAccessibilityPrefs)
      .values({
        tenantId: auth.actor.tenantId,
        learnerId,
        prefs: next,
        version: nextVersion,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [s.webLearnerAccessibilityPrefs.tenantId, s.webLearnerAccessibilityPrefs.learnerId],
        set: { prefs: next, version: nextVersion, updatedAt: now },
      });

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

    const res = ok({
      status: existing ? "updated" : "created",
      learnerId,
      prefs: next,
      version: nextVersion,
    });
    res.headers.set("Cache-Control", "private, no-store, max-age=0");
    res.headers.set("ETag", `"${nextVersion}"`);
    return res;
  });
}
