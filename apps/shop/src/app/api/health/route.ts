export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({
    status: "ok",
    sha: process.env.GIT_SHA || process.env.AGENT_BUILD_SHA || null,
  });
}
