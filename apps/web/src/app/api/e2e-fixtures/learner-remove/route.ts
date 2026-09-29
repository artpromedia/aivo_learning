/**
 * POST /api/e2e-fixtures/learner-remove — staging-only removal of an
 * E2E-managed learner from the web roster mirror (aivo_web.learners).
 *
 * The parent roster (GET /api/parent/learners) reads this mirror, so a learner
 * family-svc's e2e-learner-remove deleted canonically still rendered as a
 * roster chip and failed roster.transient-bounded (Deploy-Staging #919,
 * "Ctl598s1 E2E"). Same guards as the family-svc route: the STORED name must
 * be in the server-pinned namespace or declared legacy debris, the caller's
 * marker must agree, and a stale expectedName refuses. Absent is success
 * (idempotent).
 *
 * Triple-gated (WEB_TEST_MODE=1 + NODE_ENV!=production + x-fixture-auth) —
 * 404 on any gate failure, indistinguishable from an absent route.
 */
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { appendAudit } from "@/server/core/audit";
import { fixtureRequestAllowed } from "@/server/core/fixture-gate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const E2E_LEGACY_PER_RUN_RE = /^(Ext|Ctl)[0-9]+[a-z][0-9]+$/;
const E2E_LEGACY_MARKER_FIRST_NAMES = ["E2E Alpha", "E2E Beta", "E2E Setup"];

export async function POST(req: Request) {
  if (!fixtureRequestAllowed(req)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const marker = (process.env.E2E_LEARNER_NAME_MARKER || "E2E").trim();
  const body = (await req.json().catch(() => null)) as
    | { learnerId?: string; expectedName?: string; nameMarker?: string }
    | null;
  const learnerId = String(body?.learnerId ?? "").trim();
  const callerMarker = String(body?.nameMarker ?? "").trim();
  if (!learnerId) {
    return NextResponse.json({ error: "unprocessable_fixture", detail: "learner_id_required" }, { status: 422 });
  }
  if (callerMarker.toLowerCase() !== marker.toLowerCase()) {
    return NextResponse.json(
      { removed: false, reason: "marker_mismatch", detail: "the caller's E2E marker does not match this deployment's" },
      { status: 409 },
    );
  }

  const db = await getDb();
  const [learner] = await db.select().from(s.learners).where(eq(s.learners.id, learnerId));
  if (!learner) {
    return NextResponse.json({ removed: true, reason: "already_absent", detail: "learner is not in the web roster mirror" });
  }
  const storedName = `${learner.firstName ?? ""} ${learner.lastName ?? ""}`.trim();
  const tokens = storedName.split(/\s+/).filter(Boolean);
  const inNamespace =
    tokens.length >= 2 && tokens[tokens.length - 1].toLowerCase() === marker.toLowerCase();
  // Keep this pinned to required-state.yaml legacyDebris markerFirstNames and
  // perRunPattern; these names predate the marker namespace.
  const isLegacyDebris =
    E2E_LEGACY_PER_RUN_RE.test(storedName) ||
    E2E_LEGACY_MARKER_FIRST_NAMES.some((name) => {
      const first = name.slice("E2E ".length);
      return storedName.toLowerCase() === `${marker} ${first}`.toLowerCase();
    });
  if (!inNamespace && !isLegacyDebris) {
    return NextResponse.json(
      {
        removed: false,
        reason: "not_in_e2e_namespace",
        detail:
          `refusing to remove learner ${learnerId}: its stored name is neither in the E2E namespace nor declared legacy debris`,
      },
      { status: 409 },
    );
  }
  const expected = String(body?.expectedName ?? "").trim();
  if (expected && expected.toLowerCase() !== storedName.toLowerCase()) {
    return NextResponse.json(
      { removed: false, reason: "name_mismatch", detail: `refusing to remove learner ${learnerId}: stale expected name` },
      { status: 409 },
    );
  }

  await db.delete(s.learners).where(eq(s.learners.id, learnerId));
  await appendAudit(db, {
    tenantId: learner.tenantId,
    actorRole: "system",
    action: "e2e_fixture_learner_removed",
    resource: `learner/${learnerId}`,
    subjectId: learnerId,
    details: {
      storedName,
      marker,
      store: "web_mirror",
      reason: isLegacyDebris ? "e2e_legacy_debris_cleanup" : "e2e_namespace_convergence",
    },
  });
  return NextResponse.json({
    removed: true,
    reason: "removed",
    detail: `E2E-managed learner "${storedName}" removed from the web roster mirror`,
  });
}
