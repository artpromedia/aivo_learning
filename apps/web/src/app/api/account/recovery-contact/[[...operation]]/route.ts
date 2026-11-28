import { auth } from "@clerk/nextjs/server";
import { NextResponse, type NextRequest } from "next/server";
import { accessEntryEnabled } from "@/lib/auth/access-entry";
import { getSession } from "@/lib/auth/session";
import { clientIpFromHeaders } from "@/lib/client-ip";
import { buildUpstreamUrl, serviceBaseUrl } from "@/lib/services/registry";

type Context = { params: Promise<{ operation?: string[] }> };
const methods: Record<string, string[]> = {
  "": ["GET"],
  phone: ["POST", "DELETE"],
  "phone/confirm": ["POST"],
};
const headers = { "cache-control": "no-store", "referrer-policy": "no-referrer" };
async function forward(req: NextRequest, context: Context) {
  const op = ((await context.params).operation ?? []).join("/");
  if (!accessEntryEnabled() || !Object.hasOwn(methods, op) || !methods[op]!.includes(req.method)) {
    return NextResponse.json({ error: "unavailable" }, { status: 404, headers });
  }
  const session = await getSession();
  if (!session || session.role === "learner" || session.provider !== "clerk") {
    return NextResponse.json({ error: "unauthorized" }, { status: 401, headers });
  }
  const base = serviceBaseUrl("identity");
  if (!base) return NextResponse.json({ error: "unavailable" }, { status: 503, headers });
  try {
    const state = await auth();
    const token = await state.getToken();
    if (!token) return NextResponse.json({ error: "unauthorized" }, { status: 401, headers });
    const ip = clientIpFromHeaders(req.headers);
    const response = await fetch(
      buildUpstreamUrl(base, ["api", "account", "recovery-contact", ...op.split("/")], ""),
      {
        method: req.method,
        cache: "no-store",
        redirect: "error",
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": "application/json",
          ...(ip ? { "x-forwarded-for": ip } : {}),
        },
        ...(req.method === "POST" ? { body: JSON.stringify(await req.json()) } : {}),
        signal: AbortSignal.timeout(10000),
      },
    );
    return new NextResponse(await response.text(), {
      status: response.status,
      headers: { ...headers, "content-type": "application/json" },
    });
  } catch {
    return NextResponse.json({ error: "unavailable" }, { status: 503, headers });
  }
}
export { forward as GET, forward as POST, forward as DELETE };
