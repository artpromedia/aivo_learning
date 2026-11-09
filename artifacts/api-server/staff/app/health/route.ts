import { NextResponse } from "next/server";
import { DEPLOYMENT_MARKER } from "@/lib/env";

/** Approved /health endpoint (§4 allowed path). Mirrors /api/health. */
export function GET() {
  return NextResponse.json(
    { status: "ok", app: "platform-admin", marker: DEPLOYMENT_MARKER },
    { headers: { "cache-control": "no-store" } },
  );
}
