/**
 * Per-device learner-profile registry (F-07) — shared server helpers.
 *
 * The learner PIN sign-in screen is PRE-auth (no session yet), so the chooser can't be scoped to a
 * signed-in guardian. Instead we remember, per DEVICE, which learner profiles have been set up here —
 * exactly like a streaming app's "who's watching?" picker. The device's known learner ids are kept in
 * an httpOnly cookie (`aivo_learner_profiles`); the server resolves each id against the real `learners`
 * table and only returns profiles that (a) still exist and (b) have a stage PIN set, so a returning
 * learner can pick their tile and enter their PIN.
 *
 * These helpers live OUTSIDE the route module so they can be shared by the GET/POST handlers AND the
 * server-rendered sign-in page. A Next.js `route.ts` may only export HTTP handlers + route config;
 * exporting these here keeps the route file valid.
 */
import { SignJWT, jwtVerify } from "jose";
import { accessEntryEnabled } from "@/lib/auth/access-entry";
import { resolveLearnerPictureKey, type LearnerPictureKey } from "@/lib/auth/learner-picture";
import { sessionSecret } from "@/lib/auth/cookie-crypto";
import { and, inArray, isNotNull, or } from "drizzle-orm";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { type Db } from "@/server/db/client";
import { learners } from "@/server/db/schema";

export const DEVICE_PROFILES_COOKIE = "aivo_learner_profiles";
export const PAIRED_PROFILES_COOKIE = "aivo_paired_profiles";
const pairingAudience = "aivo:paired-learner-device";
export const MAX_PROFILES = 12; // sane cap for a shared family device

export interface DeviceLearnerProfile {
  id: string;
  name: string;
  initials?: string;
  avatarColor?: string;
  pictureKey: LearnerPictureKey;
}

/** Read + sanitize the device's stored learner ids from the httpOnly cookie. */
export async function readCookieIds(): Promise<string[]> {
  const store = await cookies();
  try {
    let parsed: unknown;
    if (accessEntryEnabled()) {
      const paired = store.get(PAIRED_PROFILES_COOKIE)?.value;
      if (!paired) return [];
      const {payload} = await jwtVerify(paired, sessionSecret(), {algorithms:["HS256"],audience:pairingAudience});
      parsed = payload.profileIds;
    } else {
      const raw = store.get(DEVICE_PROFILES_COOKIE)?.value;
      if (!raw) return [];
      parsed = JSON.parse(raw);
    }
    return sanitizeIds(parsed);
  } catch {
    return [];
  }
}

function sanitizeIds(value:unknown):string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((id): id is string => typeof id === "string" && id.length > 0 && id.length <= 128))].slice(0, MAX_PROFILES);
}

/** These candidates may be untrusted. Only an authenticated, scoped re-pair may resolve them. */
export async function readPreviousPairingCandidates():Promise<string[]> {
  const raw=(await cookies()).get(DEVICE_PROFILES_COOKIE)?.value;
  if (!raw) return [];
  try {return sanitizeIds(JSON.parse(raw));} catch {return [];}
}

const initialsOf = (first: string, last: string) => `${first.slice(0, 1)}${last.slice(0, 1)}`.trim().toUpperCase() || first.slice(0, 1).toUpperCase();

/** Resolve an explicit id list into real, PIN-enabled learner profiles (order preserved). */
export async function resolveDeviceProfilesFrom(db: Db, ids: string[]): Promise<{ profiles: DeviceLearnerProfile[]; liveIds: string[] }> {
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
      pictureKey: resolveLearnerPictureKey({ id: r.id, avatarColor: r.avatarColor }),
    })),
    liveIds: ordered.map((r) => r.id),
  };
}

/**
 * Resolve the device's stored ids into real, PIN-enabled learner profiles. Ids that no longer resolve
 * to an existing learner with a PIN are dropped (self-healing). Shared by the GET handler AND the
 * server-rendered sign-in page, so both read the SAME registry. Returns the surviving ids too so the
 * caller can prune the cookie.
 */
export async function resolveDeviceProfiles(db: Db): Promise<{ profiles: DeviceLearnerProfile[]; liveIds: string[] }> {
  const ids = await readCookieIds();
  return resolveDeviceProfilesFrom(db, ids);
}

/** Persist the (pruned) id list back onto the httpOnly device cookie. */
export async function writeProfilesCookie(res: NextResponse, ids: string[]) {
  const options = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  };
  if (accessEntryEnabled()) {
    // Only scoped onboarding writes and pruning of prior signed IDs can reach here.
    const proof = await new SignJWT({profileIds:ids}).setProtectedHeader({alg:"HS256"})
      .setAudience(pairingAudience).setIssuedAt().setExpirationTime("365d").sign(sessionSecret());
    res.cookies.set(PAIRED_PROFILES_COOKIE,proof,options);
  }
  res.cookies.set(DEVICE_PROFILES_COOKIE,JSON.stringify(ids),options);
}
