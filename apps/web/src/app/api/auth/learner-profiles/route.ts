/**
 * Per-device learner-profile registry (F-07).
 *
 * The learner PIN sign-in screen is PRE-auth (no session yet), so the chooser can't be scoped to a
 * signed-in guardian. Instead we remember, per DEVICE, which learner profiles have been set up here —
 * exactly like a streaming app's "who's watching?" picker. The device's known learner ids are kept in
 * an httpOnly cookie (`aivo_learner_profiles`); the server resolves each id against the real `learners`
 * table and only returns profiles that (a) still exist and (b) have a stage PIN set, so a returning
 * learner can pick their tile and enter their PIN. Adding is done at the end of onboarding's Create-PIN
 * step (POST). No fixtures, no empty stub — the list is the real set of PIN-enabled learners on device.
 */
import { and, eq, inArray, isNotNull, or } from "drizzle-orm";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { appendAudit } from "@/server/core/audit";
import { guard, ok, fail, getActor } from "@/server/core/http";
import { assertCanReadLearner } from "@/server/core/scope";
import { parseJson } from "@/server/core/validate";
import { getDb, type Db } from "@/server/db/client";
import { learners } from "@/server/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const DEVICE_PROFILES_COOKIE = "aivo_learner_profiles";
const MAX_PROFILES = 12; // sane cap for a shared family device

export interface DeviceLearnerProfile {
  id: string;
  name: string;
  initials?: string;
  avatarColor?: string;
}

/** Read + sanitize the device's stored learner ids from the httpOnly cookie. */
async function readCookieIds(): Promise<string[]> {
  const raw = (await cookies()).get(DEVICE_PROFILES_COOKIE)?.value;
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    // de-dupe, keep only non-empty strings, cap length
    return Array.from(new Set(parsed.filter((x): x is string => typeof x === "string" && x.length > 0))).slice(0, MAX_PROFILES);
  } catch {
    return [];
  }
}

const initialsOf = (first: string, last: string) => `${first.slice(0, 1)}${last.slice(0, 1)}`.trim().toUpperCase() || first.slice(0, 1).toUpperCase();

/**
 * Resolve the device's stored ids into real, PIN-enabled learner profiles. Ids that no longer resolve
 * to an existing learner with a PIN are dropped (self-healing). Shared by the GET handler AND the
 * server-rendered sign-in page, so both read the SAME registry. Returns the surviving ids too so the
 * caller can prune the cookie.
 */
export async function resolveDeviceProfiles(db: Db): Promise<{ profiles: DeviceLearnerProfile[]; liveIds: string[] }> {
  const ids = await readCookieIds();
  if (ids.length === 0) return { profiles: [], liveIds: [] };
  const rows = await db
    .select({ id: learners.id, firstName: learners.firstName, lastName: learners.lastName, avatarColor: learners.avatarColor })
    .from(learners)
    // A learner has a PIN if EITHER store recorded one: the local pin_hash OR the
    // store-agnostic stage_pin_set_at marker (set even when identity-svc holds
    // the PIN and pin_hash is NULL) — so remote-PIN learners still appear.
    .where(and(inArray(learners.id, ids), or(isNotNull(learners.pinHash), isNotNull(learners.stagePinSetAt))));
  const byId = new Map(rows.map((r) => [r.id, r]));
  // Preserve the device's insertion order.
  const ordered = ids.map((id) => byId.get(id)).filter((r): r is NonNullable<typeof r> => !!r);
  const profiles = ordered.map((r) => ({
    id: r.id,
    name: `${r.firstName}${r.lastName ? ` ${r.lastName.slice(0, 1)}.` : ""}`.trim(),
    initials: initialsOf(r.firstName, r.lastName),
    avatarColor: r.avatarColor,
  }));
  return { profiles, liveIds: ordered.map((r) => r.id) };
}

/** GET — the device's known, PIN-enabled learner profiles for the sign-in chooser. */
export async function GET() {
  return guard(async () => {
    const db = await getDb();
    const { profiles, liveIds } = await resolveDeviceProfiles(db);
    const res = ok(profiles);
    // Self-heal: if some stored ids no longer resolve (learner deleted / PIN cleared), prune them.
    const stored = await readCookieIds();
    if (liveIds.length !== stored.length) writeProfilesCookie(res, liveIds);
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
    writeProfilesCookie(res, liveIds);
    return res;
  });
}

/** Resolve an explicit id list (used by POST before the cookie is written). */
async function resolveDeviceProfilesFrom(db: Db, ids: string[]): Promise<{ profiles: DeviceLearnerProfile[]; liveIds: string[] }> {
  if (ids.length === 0) return { profiles: [], liveIds: [] };
  const rows = await db
    .select({ id: learners.id, firstName: learners.firstName, lastName: learners.lastName, avatarColor: learners.avatarColor })
    .from(learners)
    // A learner has a PIN if EITHER store recorded one: the local pin_hash OR the
    // store-agnostic stage_pin_set_at marker (set even when identity-svc holds
    // the PIN and pin_hash is NULL) — so remote-PIN learners still appear.
    .where(and(inArray(learners.id, ids), or(isNotNull(learners.pinHash), isNotNull(learners.stagePinSetAt))));
  const byId = new Map(rows.map((r) => [r.id, r]));
  const ordered = ids.map((id) => byId.get(id)).filter((r): r is NonNullable<typeof r> => !!r);
  return {
    profiles: ordered.map((r) => ({
      id: r.id,
      name: `${r.firstName}${r.lastName ? ` ${r.lastName.slice(0, 1)}.` : ""}`.trim(),
      initials: initialsOf(r.firstName, r.lastName),
      avatarColor: r.avatarColor,
    })),
    liveIds: ordered.map((r) => r.id),
  };
}

/** Persist the (pruned) id list back onto the httpOnly device cookie. */
function writeProfilesCookie(res: NextResponse, ids: string[]) {
  res.cookies.set(DEVICE_PROFILES_COOKIE, JSON.stringify(ids), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365, // 1 year — this is a durable per-device registry
  });
}
