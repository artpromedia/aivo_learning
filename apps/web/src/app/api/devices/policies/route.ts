import { z } from "zod";
import { authorize, ok, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { listPolicies, upsertPolicy, PolicyConfig, PolicyScope, FLEET_SCOPE } from "@/server/services/devices/policy";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/devices/policies — every policy scope (fleet default + pools). */
export async function GET() {
  return guard(async () => {
    const auth = await authorize("device:manage");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    return ok(await listPolicies(db, auth.actor));
  });
}

const Body = z.object({
  scope: PolicyScope.default(FLEET_SCOPE),
  config: PolicyConfig,
});

/** PUT /api/devices/policies — upsert a scope's config (version bump + checksum + audit). */
export async function PUT(req: Request) {
  return guard(async () => {
    const auth = await authorize("device:manage");
    if (auth instanceof NextResponse) return auth;
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    return ok(await upsertPolicy(db, auth.actor, parsed.data.scope ?? FLEET_SCOPE, parsed.data.config));
  });
}
