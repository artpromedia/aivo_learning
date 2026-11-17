/**
 * /api/__test__/analytics-probe — staging-only learner-analytics health & DB
 * readback fixture (M0 / P11 analytics_healthy launch ledger producer).
 *
 * Allows the protected analytics observer (`scripts/release/observe-learner-analytics.mjs`)
 * to:
 *   1. Read back DB counts and distinct schemaVersion values in
 *      `web_learner_events` scoped strictly to an explicit synthetic
 *      `probe-analytics-*` idempotency-key prefix (zero row payloads, zero PII).
 *   2. Optionally exchange an already-authenticated parent session (verified via
 *      `getActor()` + `assertCanReadLearner()`) for a real `learner` session cookie
 *      to drive the real `POST /api/learner-analytics` intake route end-to-end,
 *      and clean up `probe-analytics-*` rows afterwards.
 *
 * Triple-gated (`WEB_TEST_MODE=1` + `AIVO_DEPLOY_ENV !== "production"` +
 * `x-fixture-auth === FIXTURE_AUTH_TOKEN`) — returns 404 on any gate failure,
 * indistinguishable from an absent route.
 */
import { and, eq, like } from "drizzle-orm";
import { NextResponse } from "next/server";
import { writeSession } from "@/lib/auth/session";
import { LEARNER_ANALYTICS_SCHEMA_VERSION } from "@/lib/learner-analytics";
import { appendAudit } from "@/server/core/audit";
import { fixtureRequestAllowed } from "@/server/core/fixture-gate";
import { getActor } from "@/server/core/http";
import { assertCanReadLearner } from "@/server/core/scope";
import { getDb } from "@/server/db/client";
import * as s from "@/server/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PROBE_PREFIX_RE = /^probe-analytics-[a-zA-Z0-9-]{8,64}$/;

export async function GET(req: Request) {
  if (!fixtureRequestAllowed(req)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const url = new URL(req.url);
  const keyPrefix = (url.searchParams.get("keyPrefix") ?? "").trim();
  const learnerId = (url.searchParams.get("learnerId") ?? "").trim();
  if (!PROBE_PREFIX_RE.test(keyPrefix)) {
    return NextResponse.json(
      {
        error: "unprocessable_fixture",
        detail: "keyPrefix must match /^probe-analytics-[a-zA-Z0-9-]{8,64}$/",
      },
      { status: 422 },
    );
  }

  const db = await getDb();
  const where = learnerId
    ? and(
        like(s.webLearnerEvents.idempotencyKey, `${keyPrefix}%`),
        eq(s.webLearnerEvents.learnerId, learnerId),
      )
    : like(s.webLearnerEvents.idempotencyKey, `${keyPrefix}%`);

  const rows = await db
    .select({
      id: s.webLearnerEvents.id,
      schemaVersion: s.webLearnerEvents.schemaVersion,
    })
    .from(s.webLearnerEvents)
    .where(where);

  const distinctSchemaVersions = [...new Set(rows.map((r) => String(r.schemaVersion)))].sort();

  return NextResponse.json({
    ok: true,
    service: "web",
    sha: process.env.GIT_SHA || process.env.GIT_COMMIT || null,
    schemaVersion: LEARNER_ANALYTICS_SCHEMA_VERSION,
    keyPrefix,
    matchedRows: rows.length,
    distinctSchemaVersions,
  });
}

export async function POST(req: Request) {
  if (!fixtureRequestAllowed(req)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const actor = await getActor();
  if (!actor) {
    return NextResponse.json(
      { error: "unauthenticated", detail: "Parent or staff session required" },
      { status: 401 },
    );
  }

  const body = (await req.json().catch(() => null)) as
    | { action?: string; learnerId?: string; keyPrefix?: string }
    | null;
  const action = String(body?.action ?? "").trim();
  const db = await getDb();

  if (action === "learner_session") {
    const learnerId = String(body?.learnerId ?? "").trim();
    if (!learnerId) {
      return NextResponse.json(
        { error: "unprocessable_fixture", detail: "learner_id_required" },
        { status: 422 },
      );
    }
    const [learner] = await db
      .select({ id: s.learners.id, tenantId: s.learners.tenantId, firstName: s.learners.firstName })
      .from(s.learners)
      .where(eq(s.learners.id, learnerId))
      .limit(1);
    if (!learner) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    if (!(await assertCanReadLearner(db, actor, learner.id))) {
      return NextResponse.json({ error: "forbidden" }, { status: 403 });
    }

    await writeSession({
      userId: learner.id,
      role: "learner",
      tenantId: learner.tenantId,
      ...(learner.firstName ? { name: learner.firstName } : {}),
    });

    await appendAudit(db, {
      tenantId: learner.tenantId,
      actorId: actor.id,
      actorRole: actor.role,
      action: "e2e_fixture_analytics_probe_session",
      resource: `fixture/analytics-probe/session`,
      subjectId: learner.id,
      details: { store: "web-local" },
    });

    return NextResponse.json({ ok: true, learnerId: learner.id, tenantId: learner.tenantId });
  }

  if (action === "cleanup") {
    const keyPrefix = String(body?.keyPrefix ?? "").trim();
    if (!PROBE_PREFIX_RE.test(keyPrefix)) {
      return NextResponse.json(
        {
          error: "unprocessable_fixture",
          detail: "keyPrefix must match /^probe-analytics-[a-zA-Z0-9-]{8,64}$/",
        },
        { status: 422 },
      );
    }
    const deleted = await db
      .delete(s.webLearnerEvents)
      .where(like(s.webLearnerEvents.idempotencyKey, `${keyPrefix}%`))
      .returning({ id: s.webLearnerEvents.id });

    return NextResponse.json({ ok: true, deleted: deleted.length });
  }

  return NextResponse.json(
    { error: "unprocessable_fixture", detail: "unsupported_action" },
    { status: 422 },
  );
}
