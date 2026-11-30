/**
 * PR2: District Learner SSO (Rostered-Only) & Revocable QR/Badge Login.
 *
 * Security & tenant invariants:
 *   1. NEVER JIT-create a learner from an external IdP (SAML, OIDC, Clever,
 *      ClassLink, or Google). District learners must already exist on the
 *      tenant's roster (`users.role === "LEARNER"` + active `learners` row).
 *      Any un-rostered IdP identity is refused with `403 learner_not_rostered`.
 *   2. QR/badge tokens are tenant-scoped, HMAC-SHA256 signed, time-limited,
 *      issued only by an authorized teacher/admin for a rostered learner in
 *      their tenant, and immediately revocable by badgeId or learnerId.
 *   3. Learner sessions minted here carry `role: "LEARNER"` only — never
 *      elevated staff/parent capabilities.
 */
import crypto from "node:crypto";
import { and, eq, isNull, or, sql } from "drizzle-orm";
import { learners, users } from "@aivo/db";
import { timingSafeEqualString } from "@aivo/security";

export type LearnerSsoProvider = "saml" | "oidc" | "clever" | "classlink" | "google";

export const INSTANT_LEARNER_SSO_PROVIDERS = new Set<LearnerSsoProvider>([
  "clever",
  "classlink",
  "google",
]);

export interface RosteredLearnerLookupInput {
  tenantId: string;
  email?: string | null;
  externalId?: string | null;
  provider: LearnerSsoProvider;
}

export type RosteredLearnerResolution =
  | {
      matched: true;
      user: any;
      learner: any;
    }
  | {
      matched: false;
      code: "learner_not_rostered" | "learner_deactivated" | "learner_identity_ambiguous";
      message: string;
    };

/**
 * Match a federated student assertion strictly against an existing rostered
 * learner record in `tenantId`. Never creates a user or learner row.
 */
export async function resolveRosteredLearnerForSso(
  db: any,
  input: RosteredLearnerLookupInput,
): Promise<RosteredLearnerResolution> {
  const tenantId = (input.tenantId ?? "").trim();
  const normalizedEmail = (input.email ?? "").trim().toLowerCase();
  const externalId = (input.externalId ?? "").trim();

  if (!tenantId || (!normalizedEmail && !externalId)) {
    return {
      matched: false,
      code: "learner_not_rostered",
      message:
        "No rostered student account was found for this school sign-in. Ask your teacher or district administrator to roster this learner before signing in.",
    };
  }

  const predicates = [];
  if (normalizedEmail) {
    predicates.push(sql`lower(${users.email}) = ${normalizedEmail}`);
  }
  if (externalId) {
    predicates.push(eq(users.externalId, externalId));
  }

  // BE-01: fetch up to two rows so an email that belongs to one learner and an
  // external ID that belongs to another can never resolve to an arbitrary row.
  const candidates: any[] = await db
    .select()
    .from(users)
    .where(
      and(
        eq(users.tenantId, tenantId),
        eq(users.role, "LEARNER"),
        predicates.length === 1 ? predicates[0]! : or(...predicates),
      ),
    )
    .limit(2);
  const distinctIds = new Set((candidates ?? []).map((row) => row?.id).filter(Boolean));
  if (distinctIds.size > 1) {
    return {
      matched: false,
      code: "learner_identity_ambiguous",
      message:
        "This school sign-in matches more than one student account. Ask your teacher or district administrator to correct the roster before signing in.",
    };
  }
  const matchedUser = candidates?.[0];

  if (!matchedUser) {
    return {
      matched: false,
      code: "learner_not_rostered",
      message:
        "No rostered student account was found for this school sign-in. Ask your teacher or district administrator to roster this learner before signing in.",
    };
  }

  if (matchedUser.isActive === false || matchedUser.deactivatedAt) {
    return {
      matched: false,
      code: "learner_deactivated",
      message: "This student account is currently inactive. Contact your teacher or district administrator.",
    };
  }

  const [learnerRow] = await db
    .select()
    .from(learners)
    .where(
      and(
        eq(learners.tenantId, tenantId),
        eq(learners.userId, matchedUser.id),
        isNull(learners.districtReleasedAt),
      ),
    )
    .limit(1);

  if (!learnerRow) {
    return {
      matched: false,
      code: "learner_not_rostered",
      message:
        "No active rostered student profile was found for this school sign-in. Ask your teacher or district administrator to roster this learner before signing in.",
    };
  }

  return { matched: true, user: matchedUser, learner: learnerRow };
}

/* --------------------- Revocable QR / Badge Login Tokens --------------------- */

export interface LearnerBadgePayload {
  v: 1;
  badgeId: string;
  tenantId: string;
  learnerId: string;
  learnerUserId: string;
  issuedBy: string;
  issuedAt: number;
  expiresAt: number;
}

export interface IssuedLearnerBadge {
  badgeId: string;
  badgeToken: string;
  qrPayload: string;
  tenantId: string;
  learnerId: string;
  issuedBy: string;
  expiresAt: string;
}

export type LearnerBadgeVerifyResult =
  | { valid: true; payload: LearnerBadgePayload }
  | { valid: false; code: "invalid_badge" | "badge_expired" | "badge_revoked"; message: string };

interface RevocationEntry {
  revokedAt: number;
  revokedBy: string;
  tenantId: string;
}

const revokedBadgeIds = new Map<string, RevocationEntry>();
const learnerBadgeEpoch = new Map<string, number>();

let ephemeralDevBadgeSecret: string | null = null;

function resolveBadgeSecret(env: NodeJS.ProcessEnv = process.env): string {
  const configured = (env.LEARNER_BADGE_SECRET || env.AUTH_SECRET || "").trim();
  if (configured.length >= 16) return configured;
  const prodLike = new Set(["production", "prod", "staging"]);
  if (
    [env.NODE_ENV, env.ENV, env.APP_ENV].some(
      (v) => typeof v === "string" && prodLike.has(v.trim().toLowerCase()),
    )
  ) {
    throw new Error(
      "LEARNER_BADGE_SECRET or AUTH_SECRET (>=16 chars) is required in production/staging for learner QR badges",
    );
  }
  if (!ephemeralDevBadgeSecret) {
    ephemeralDevBadgeSecret = crypto.randomBytes(32).toString("hex");
  }
  return ephemeralDevBadgeSecret;
}

function signBadgeBody(bodyB64: string, env: NodeJS.ProcessEnv = process.env): string {
  return crypto
    .createHmac("sha256", resolveBadgeSecret(env))
    .update(`aivo.learner-badge.v1.${bodyB64}`)
    .digest("base64url");
}

const DEFAULT_BADGE_TTL_HOURS = 24 * 30; // 30 days (teacher-revocable at any instant)
const MAX_BADGE_TTL_HOURS = 24 * 180; // 180 days max

export function issueLearnerBadgeToken(input: {
  tenantId: string;
  learnerId: string;
  learnerUserId: string;
  issuedBy: string;
  ttlHours?: number;
  nowMs?: number;
  env?: NodeJS.ProcessEnv;
}): IssuedLearnerBadge {
  const now = input.nowMs ?? Date.now();
  const rawHours = input.ttlHours ?? DEFAULT_BADGE_TTL_HOURS;
  const ttlHours = Math.max(1, Math.min(MAX_BADGE_TTL_HOURS, Math.floor(rawHours)));
  const expiresAt = now + ttlHours * 3600_000;
  const badgeId = `bdg_${crypto.randomBytes(12).toString("hex")}`;
  const payload: LearnerBadgePayload = {
    v: 1,
    badgeId,
    tenantId: input.tenantId,
    learnerId: input.learnerId,
    learnerUserId: input.learnerUserId,
    issuedBy: input.issuedBy,
    issuedAt: now,
    expiresAt,
  };
  const bodyB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = signBadgeBody(bodyB64, input.env);
  const badgeToken = `aivo_badge_v1.${bodyB64}.${sig}`;
  return {
    badgeId,
    badgeToken,
    qrPayload: `aivo://badge?t=${encodeURIComponent(badgeToken)}`,
    tenantId: input.tenantId,
    learnerId: input.learnerId,
    issuedBy: input.issuedBy,
    expiresAt: new Date(expiresAt).toISOString(),
  };
}

export function extractBadgeToken(rawInput: string): string {
  const trimmed = (rawInput ?? "").trim();
  if (trimmed.startsWith("aivo://badge")) {
    try {
      const u = new URL(trimmed);
      return (u.searchParams.get("t") ?? "").trim();
    } catch {
      return trimmed;
    }
  }
  return trimmed;
}

export function verifyLearnerBadgeToken(
  rawToken: string,
  opts: { nowMs?: number; env?: NodeJS.ProcessEnv } = {},
): LearnerBadgeVerifyResult {
  const token = extractBadgeToken(rawToken);
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "aivo_badge_v1") {
    return {
      valid: false,
      code: "invalid_badge",
      message: "This student badge code is not valid. Ask your teacher for a new badge.",
    };
  }
  const [, bodyB64, sig] = parts;
  if (!bodyB64 || !sig) {
    return {
      valid: false,
      code: "invalid_badge",
      message: "This student badge code is not valid. Ask your teacher for a new badge.",
    };
  }

  const expectedSig = signBadgeBody(bodyB64, opts.env);
  if (!timingSafeEqualString(sig, expectedSig)) {
    return {
      valid: false,
      code: "invalid_badge",
      message: "This student badge signature could not be verified. Ask your teacher for a new badge.",
    };
  }

  let payload: LearnerBadgePayload;
  try {
    payload = JSON.parse(Buffer.from(bodyB64, "base64url").toString("utf8")) as LearnerBadgePayload;
  } catch {
    return {
      valid: false,
      code: "invalid_badge",
      message: "This student badge code could not be read. Ask your teacher for a new badge.",
    };
  }

  if (
    payload.v !== 1 ||
    !payload.badgeId ||
    !payload.tenantId ||
    !payload.learnerId ||
    !payload.learnerUserId
  ) {
    return {
      valid: false,
      code: "invalid_badge",
      message: "This student badge payload is incomplete. Ask your teacher for a new badge.",
    };
  }

  const now = opts.nowMs ?? Date.now();
  if (now >= payload.expiresAt) {
    return {
      valid: false,
      code: "badge_expired",
      message: "This student badge has expired. Ask your teacher to print a fresh badge.",
    };
  }

  const revoked = revokedBadgeIds.get(payload.badgeId);
  if (revoked && revoked.tenantId === payload.tenantId) {
    return {
      valid: false,
      code: "badge_revoked",
      message: "This student badge was revoked by a teacher or administrator. Ask your teacher for a new badge.",
    };
  }

  const epochKey = `${payload.tenantId}:${payload.learnerId}`;
  const minIssuedAt = learnerBadgeEpoch.get(epochKey);
  if (minIssuedAt !== undefined && payload.issuedAt <= minIssuedAt) {
    return {
      valid: false,
      code: "badge_revoked",
      message: "This student badge was revoked by a teacher or administrator. Ask your teacher for a new badge.",
    };
  }

  return { valid: true, payload };
}

export function revokeLearnerBadge(input: {
  tenantId: string;
  badgeId?: string;
  learnerId?: string;
  revokedBy: string;
  nowMs?: number;
}): { revoked: boolean } {
  const now = input.nowMs ?? Date.now();
  if (input.badgeId) {
    revokedBadgeIds.set(input.badgeId, {
      tenantId: input.tenantId,
      revokedBy: input.revokedBy,
      revokedAt: now,
    });
    return { revoked: true };
  }
  if (input.learnerId) {
    learnerBadgeEpoch.set(`${input.tenantId}:${input.learnerId}`, now);
    return { revoked: true };
  }
  return { revoked: false };
}

export function _resetLearnerBadgeRevocationsForTests(): void {
  revokedBadgeIds.clear();
  learnerBadgeEpoch.clear();
}
