import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { serverAuthCapabilities, serverCapabilityDiagnosis } from "@/lib/auth/provider-mode";

const sha256Hex = (raw: string) => createHash("sha256").update(raw).digest("hex");

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Deployed auth-capability preflight (spec/03, docs/auth/clerk-method-capabilities.md).
 * Returns the capability states /signin renders — resolved by the same
 * serverAuthCapabilities() over the same process env — plus a nonsecret
 * diagnosis of the manifest behind them and the serving pod/build identity,
 * so scripts/ci/deployed-capability-preflight.mjs can prove every replica
 * holds the same verified manifest before browser journeys spend minutes
 * timing out on withdrawn controls. Unauthenticated on purpose: it exposes
 * nothing /signin does not already reveal (which methods are offered) beyond
 * the manifest timestamp, verdicts and digest. Never the env or any key.
 */
export async function GET() {
  return NextResponse.json(
    {
      status: "success",
      data: {
        capabilities: serverAuthCapabilities(),
        manifest: serverCapabilityDiagnosis(process.env, sha256Hex),
        pod: process.env.HOSTNAME || null,
        sha: process.env.GIT_SHA || null,
        observedAt: new Date().toISOString(),
      },
    },
    { headers: { "cache-control": "no-store" } },
  );
}
