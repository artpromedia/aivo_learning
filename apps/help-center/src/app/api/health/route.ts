/** Liveness/readiness probe — mirrors the k8s probe path. No DB dependency. */
export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json({
    status: "ok",
    service: "help-center",
    sha: process.env.GIT_SHA || process.env.AGENT_BUILD_SHA || null,
  });
}
