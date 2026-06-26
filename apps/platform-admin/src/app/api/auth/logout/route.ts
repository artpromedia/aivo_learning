import { NextResponse, type NextRequest } from "next/server";
import { clearPlatformSession } from "@/lib/auth/session";

/**
 * Host-scoped logout (§10). Clears ONLY the platform session cookie on this
 * host; it does not (and cannot) clear the customer app's session on
 * district.aivolearning.com — the cookies are independent and host-only.
 */
async function handle(req: NextRequest) {
  await clearPlatformSession();
  return NextResponse.redirect(new URL("/login", req.url));
}

export const GET = handle;
export const POST = handle;
