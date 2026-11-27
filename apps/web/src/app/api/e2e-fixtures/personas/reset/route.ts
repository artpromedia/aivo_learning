/**
 * POST /api/__test__/personas/reset (via next.config.mjs rewrite to
 * /api/e2e-fixtures/personas/reset) — staging-only synthetic persona resetter (D-02).
 *
 * Triple-gated (WEB_TEST_MODE=1 + non-production + x-fixture-auth) — returns
 * 404 on any gate failure, indistinguishable from an absent route.
 */
import { NextResponse } from "next/server";
import { getDb } from "@/server/db/client";
import { fixtureRequestAllowed } from "@/server/core/fixture-gate";
import {
  applyStagingPersonas,
  validateStagingPersonasPayload,
} from "@/server/services/e2e/staging-personas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!fixtureRequestAllowed(req)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  const parsed = validateStagingPersonasPayload(body);
  if (!parsed.ok) {
    return NextResponse.json(
      { error: "invalid_persona_manifest", errors: parsed.errors },
      { status: 422 },
    );
  }

  const db = await getDb();
  const result = await applyStagingPersonas(db, parsed.manifest, "reset");
  return NextResponse.json(result, { status: 200 });
}
