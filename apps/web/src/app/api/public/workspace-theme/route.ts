import { NextResponse } from "next/server";
import { resolveWorkspaceTheme } from "@/lib/theme/workspace-theme";

export const dynamic = "force-dynamic";

export function GET() {
  const response = NextResponse.json({
    version: 1,
    theme: resolveWorkspaceTheme(),
  });
  response.headers.set("Cache-Control", "public, max-age=60");
  return response;
}
