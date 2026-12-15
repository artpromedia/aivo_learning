import { NextResponse, type NextRequest } from "next/server";
import { readPlatformSession } from "@/lib/auth/session";
import { validatePlatformClaims } from "@/lib/auth/claims";
import { actorFromSession, can, Permission } from "@/lib/auth/rbac";
import { buildHighRiskAuditEvent, emitPlatformAudit } from "@/lib/auth/audit";
import { isJwtExpired, mintPlatformServiceToken } from "@/lib/auth/mint";
import { serviceBaseUrl } from "@/lib/platform-api/service-registry";
import { SESSION } from "@/lib/env";
import type { LearnerProfile } from "@/lib/platform-api/types";
import { getTranslations } from "next-intl/server";

/**
 * Field-scoped, AUDITED learner-profile read (FERPA/COPPA Tier-1).
 * ------------------------------------------------------------------
 * Learner PII is the most sensitive data in the control plane. Unlike the
 * generic BFF proxy, this route exists so that EVERY profile view writes an
 * audit event server-side — the handoff's hard requirement. It:
 *   1. validates the platform session (audience-pinned, MFA'd),
 *   2. re-checks the real `learner:read` permission (never the client claim),
 *   3. fetches the aggregated, field-scoped profile from admin-svc, and
 *   4. emits a `learner.profile.view` audit event recording actor/target/
 *      outcome — written whether the read succeeds or fails.
 * The view is read-only; mutations (impersonation, export) have their own
 * step-up-gated, separately-audited paths.
 */

const str = (v: unknown, d = ""): string => (v == null ? d : String(v));
const num = (v: unknown): number => Number(v ?? 0);
const initialsOf = (name: string): string =>
  name.split(/\s+/).map((w) => w[0]).filter(Boolean).join("").slice(0, 2).toUpperCase();

function adaptProfile(id: string, w: any, t: (key: string) => string): LearnerProfile {
  const name = str(w?.displayName ?? w?.name, t("learner"));
  const lvl = Number(w?.functioningLevel ?? w?.level ?? 1);
  // Sections whose live read FAILED upstream (admin-svc). Authoritative signal
  // for "unavailable" — we must NOT coerce those to 0/[] here (that would
  // re-fabricate the fake-zero the source route now refuses to emit).
  const unavailable: string[] = Array.isArray(w?.unavailable)
    ? w.unavailable.filter((x: unknown) => typeof x === "string")
    : [];
  const numOrNull = (section: string, v: unknown): number | null =>
    unavailable.includes(section) ? null : num(v);
  return {
    id,
    name,
    initials: initialsOf(name),
    color: str(w?.color, "#7C3AED"),
    tenant: str(w?.tenantName ?? w?.tenant, "—"),
    grade: str(w?.grade, t("ungraded")),
    level: (lvl >= 1 && lvl <= 5 ? lvl : 1) as LearnerProfile["level"],
    primaryTutor: str(w?.primaryTutor, "Nova"),
    status: w?.flagged ? "review" : "active",
    mastery: numOrNull("mastery", w?.brainClone?.mastery ?? w?.mastery),
    engagement: numOrNull("engagement", w?.brainClone?.engagement ?? w?.engagement),
    streak: numOrNull("streak", w?.brainClone?.streak ?? w?.streak),
    brainCloneSummary: unavailable.includes("brainCloneSummary")
      ? null
      : str(
          w?.brainClone?.summary,
          t("defaultLearningSummary"),
        ),
    tutors:
      unavailable.includes("tutors") || !Array.isArray(w?.tutors)
        ? []
        : w.tutors.map((t: any) => ({
            name: str(t?.name),
            subject: str(t?.subject),
            emoji: str(t?.emoji, "✨"),
            color: str(t?.color, "#7C3AED"),
            progress: num(t?.progress),
          })),
    iepGoals:
      unavailable.includes("iepGoals") || !Array.isArray(w?.iepGoals)
        ? []
        : w.iepGoals.map((g: any) => ({
            area: str(g?.area),
            description: str(g?.description),
            progress: num(g?.progress),
            status: (["on track", "needs support", "behind"].includes(str(g?.status))
              ? g.status
              : "on track") as LearnerProfile["iepGoals"][number]["status"],
          })),
    unavailable,
  };
}

function fixtureProfile(id: string, t: (key: string) => string): LearnerProfile {
  return {
    id,
    name: "Jordan P.",
    initials: "JP",
    color: "var(--brand-600)",
    tenant: "Riverside USD",
    grade: t("grade4"),
    level: 2,
    primaryTutor: "Nova",
    status: "active",
    mastery: 68,
    engagement: 81,
    streak: 12,
    brainCloneSummary:
      t("fixtureLearningSummary"),
    tutors: [
      { name: "Nova", subject: t("math"), emoji: "🔢", color: "#7C3AED", progress: 72 },
      { name: "Atlas", subject: t("reading"), emoji: "📖", color: "#0EA5E9", progress: 64 },
    ],
    iepGoals: [
      { area: t("readingFluency"), description: t("fixtureReadingGoal"), progress: 70, status: "on track" },
      { area: t("selfRegulation"), description: t("fixtureRegulationGoal"), progress: 45, status: "needs support" },
    ],
    unavailable: [],
  };
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;

  const session = await readPlatformSession();
  const verdict = validatePlatformClaims(session, { audience: SESSION.audience, issuer: SESSION.issuer });
  if (!verdict.ok || !session) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  // Re-check the REAL permission from the validated session — not a client claim.
  const actor = actorFromSession(session);
  if (!can(actor, Permission.LearnerRead)) {
    return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  }

  const rawSupportReason = req.headers.get("x-support-reason") ?? req.nextUrl.searchParams.get("reason") ?? "";
  let operatorReason = "";
  try {
    operatorReason = decodeURIComponent(rawSupportReason).trim();
  } catch {
    operatorReason = rawSupportReason.trim();
  }

  const requestId = crypto.randomUUID();
  const auditBase = {
    actor: session.userId,
    role: session.role,
    permission: Permission.LearnerRead,
    action: "learner.profile.view",
    reason: operatorReason || "unspecified",
    targetTenant: session.tenantId ?? null,
    targetResource: `learner:${id}`,
    mfaAssurance: session.assuranceLevel,
    requestId,
    requestContext: {
      ip: req.headers.get("x-forwarded-for") ?? undefined,
      userAgent: req.headers.get("user-agent") ?? undefined,
      cfAccessEmail: req.headers.get("x-aivo-cf-access-email") ?? undefined,
    },
    timestamp: new Date().toISOString(),
  } as const;

  const base = serviceBaseUrl("admin");
  if (!base) {
    if (process.env.NEXT_PUBLIC_PLATFORM_FIXTURES === "true" && process.env.NODE_ENV !== "production") {
      await emitPlatformAudit(buildHighRiskAuditEvent({ ...auditBase, result: "ok" }));
      return NextResponse.json(fixtureProfile(id, await getTranslations("platformB.learners")));
    }
    await emitPlatformAudit(buildHighRiskAuditEvent({ ...auditBase, result: "error" }));
    return NextResponse.json({ error: "SERVICE_UNCONFIGURED" }, { status: 503 });
  }

  let bearer = session.accessToken;
  if (isJwtExpired(bearer)) {
    const minted = await mintPlatformServiceToken(session);
    if (minted) bearer = minted;
  }

  try {
    const upstream = await fetch(`${base}/api/admin-svc/learners/${encodeURIComponent(id)}/profile`, {
      headers: {
        accept: "application/json",
        "x-aivo-user": session.userId,
        "x-aivo-active-role": session.role,
        "x-aivo-surface": "platform-admin",
        ...(operatorReason ? { "x-support-reason": encodeURIComponent(operatorReason) } : {}),
        ...(bearer ? { authorization: `Bearer ${bearer}` } : {}),
      },
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    if (!upstream.ok) {
      await emitPlatformAudit(buildHighRiskAuditEvent({ ...auditBase, result: "error" }));
      return NextResponse.json({ error: `UPSTREAM_${upstream.status}` }, { status: upstream.status });
    }
    const wire = await upstream.json().catch(() => ({}));
    await emitPlatformAudit(buildHighRiskAuditEvent({ ...auditBase, result: "ok" }));
    return NextResponse.json(adaptProfile(id, wire, await getTranslations("platformB.learners")), { headers: { "cache-control": "no-store, private" } });
  } catch {
    await emitPlatformAudit(buildHighRiskAuditEvent({ ...auditBase, result: "error" }));
    return NextResponse.json({ error: "SERVICE_UNREACHABLE" }, { status: 502 });
  }
}
