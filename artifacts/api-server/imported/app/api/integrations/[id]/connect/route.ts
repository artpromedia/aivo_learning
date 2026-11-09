import { authorize, ok, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import {
  connectIntegration,
  type IntegrationConnectionInput,
} from "@/server/services/integrations/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    const auth = await authorize("integrations:manage");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { id } = await params;
    let input: IntegrationConnectionInput = {};
    try {
      input = (await req.json()) as IntegrationConnectionInput;
    } catch {
      // An empty request is valid for OAuth connectors. Credential connectors
      // are rejected by integration-svc until their required fields are sent.
    }
    return ok(await connectIntegration(db, auth.actor, id, input));
  });
}
