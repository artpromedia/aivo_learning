/**
 * Per-device learner-profile registry (F-07) — HTTP route.
 *
 * GET returns the device's known, PIN-enabled learner profiles for the pre-auth sign-in chooser;
 * POST registers a learner profile on this device at the end of onboarding's Create-PIN step.
 *
 * The shared registry logic (cookie <-> real `learners` resolution) lives in
 * `@/server/auth/device-learner-profiles` so it can ALSO back the server-rendered sign-in page —
 * a Next.js `route.ts` may only export HTTP handlers + route config, so shared helpers cannot live here.
 */
import { accessEntryEnabled } from "@/lib/auth/access-entry";
import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { appendAudit } from "@/server/core/audit";
import { guard, ok, fail, getActor } from "@/server/core/http";
import { assertCanReadLearner } from "@/server/core/scope";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { learners } from "@/server/db/schema";
import {
  MAX_PROFILES,
  DEVICE_PROFILES_COOKIE,
  PAIRED_PROFILES_COOKIE,
  readCookieIds,
  readPreviousPairingCandidates,
  resolveDeviceProfiles,
  resolveDeviceProfilesFrom,
  writeProfilesCookie,
} from "@/server/auth/device-learner-profiles";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET — the device's known, PIN-enabled learner profiles for the sign-in chooser. */
export async function GET() {
  return guard(async () => {
    const db = await getDb();
    const { profiles, liveIds } = await resolveDeviceProfiles(db);
    const res = ok(profiles);
    // Self-heal: if some stored ids no longer resolve (learner deleted / PIN cleared), prune them.
    const stored = await readCookieIds();
    if (liveIds.length !== stored.length) await writeProfilesCookie(res, liveIds);
    return res;
  });
}

const Body = z.object({ learnerId: z.string().min(1) });

/**
 * POST — register a learner profile on THIS device (called at the end of onboarding's Create-PIN step,
 * where the provisioning guardian/staff IS authenticated). Requires a verified session and scopes the
 * learner to the caller: only a guardian/caseload/tenant-admin who can access the learner may register
 * it, and the lookup is tenant-filtered — so a caller cannot enumerate or register another tenant's or
 * another family's learner (no IDOR). Validates the learner exists AND has a PIN set, then appends the
 * id to the device cookie. Idempotent.
 */
export async function POST(req: Request) {
  return guard(async () => {
    const actor = await getActor();
    if (!actor) return fail("UNAUTHENTICATED", "Sign in to register a learner profile on this device", 401);
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    // Tenant-scoped existence check first (does not leak cross-tenant learners).
    const [learner] = await db
      .select({ id: learners.id, pinHash: learners.pinHash, stagePinSetAt: learners.stagePinSetAt })
      .from(learners)
      .where(and(eq(learners.id, parsed.data.learnerId), eq(learners.tenantId, actor.tenantId)))
      .limit(1);
    if (!learner) return fail("NOT_FOUND", "No such learner", 404);
    // Scope: only a guardian / caseload owner / tenant-admin who can access this learner may register it.
    if (!(await assertCanReadLearner(db, actor, learner.id))) {
      return fail("FORBIDDEN", "You cannot register this learner", 403);
    }
    // Store-agnostic: a PIN set in identity-svc leaves pin_hash NULL but sets
    // stage_pin_set_at — accept either.
    if (learner.pinHash == null && learner.stagePinSetAt == null) return fail("PIN_REQUIRED", "Set a stage PIN before registering the profile", 409);

    const existing = await readCookieIds();
    const next = existing.includes(learner.id) ? existing : [learner.id, ...existing].slice(0, MAX_PROFILES);
    if (!existing.includes(learner.id)) {
      await appendAudit(db, {
        tenantId: actor.tenantId,
        actorId: actor.id,
        actorRole: actor.role,
        action: "register_device_profile",
        resource: "learner-profile",
        subjectId: learner.id,
      });
    }
    const { profiles, liveIds } = await resolveDeviceProfilesFrom(db, next);
    const res = ok(profiles);
    await writeProfilesCookie(res, liveIds);
    return res;
  });
}


/** Forget pairing on this browser. The remote learner, PIN and other devices are unaffected. */
export async function DELETE() {
  return guard(async () => {
    if (!accessEntryEnabled()) return fail("NOT_FOUND","Unavailable",404);
    const actor = await getActor();
    if (!actor || actor.role !== "parent") return fail("FORBIDDEN","A guardian session is required",403);
    const res = ok({removed:true});
    res.cookies.delete(PAIRED_PROFILES_COOKIE);
    res.cookies.delete(DEVICE_PROFILES_COOKIE);
    return res;
  });
}

/** A guardian explicitly confirms an older, unsigned device registry before it can appear pre-auth. */
export async function PATCH() {
  return guard(async () => {
    if (!accessEntryEnabled()) return fail("NOT_FOUND","Unavailable",404);
    const actor = await getActor();
    if (!actor || actor.role !== "parent") return fail("FORBIDDEN","A guardian session is required",403);
    const db=await getDb();
    const permitted = await readCookieIds();
    for(const id of await readPreviousPairingCandidates()) {
      if (permitted.length < MAX_PROFILES && !permitted.includes(id) && await assertCanReadLearner(db,actor,id)) {
        permitted.push(id);
      }
    }
    const {liveIds}=await resolveDeviceProfilesFrom(db,permitted);
    const response=ok({paired:true});
    await writeProfilesCookie(response,liveIds);
    return response;
  });
}
