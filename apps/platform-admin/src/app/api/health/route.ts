import { NextResponse } from "next/server";
import { DEPLOYMENT_MARKER } from "@/lib/env";

/**
 * Health endpoint. Returns the deployment marker so host-routing tests can prove
 * admin.aivolearning.com and district.aivolearning.com resolve to DIFFERENT
 * deployments (§19 host routing). Exempt from Cloudflare Access (cluster probes).
 */
export function GET() {
  return NextResponse.json(
    { status: "ok", app: "platform-admin", marker: DEPLOYMENT_MARKER },
    { headers: { "cache-control": "no-store" } },
  );
}
