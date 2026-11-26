// Cookieless Expo clients send their own Clerk bearer. The identity service
// authenticates the actor and owns every write and grant decision.
import { authProviderMode } from "@/lib/auth/provider-mode";
import { clientIpFromHeaders } from "@/lib/client-ip";
import { buildUpstreamUrl, serviceBaseUrl } from "@/lib/services/registry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const contact = "/api/account/recovery-contact";
const routes = new Map([
  ["GET recovery-contact", contact],
  ["POST recovery-contact/phone", contact + "/phone"],
  ["DELETE recovery-contact/phone", contact + "/phone"],
  ["POST recovery-contact/phone/confirm", contact + "/phone/confirm"],
  ["POST invitations/context", "/api/auth/invitations/context"],
  ["POST invitations/accept", "/api/auth/clerk/accept-invite"],
]);

const privateHeaders = { "cache-control": "no-store", "referrer-policy": "no-referrer" };
const failure = (error: string, status: number) => Response.json({ error }, { status, headers: privateHeaders });
type Params = { params: Promise<{ operation: string[] }> };

async function forward(req: Request, context: Params) {
  const { operation } = await context.params;
  const target = routes.get(req.method + " " + operation.join("/"));
  if (!target || process.env.AIVO_AUTH_ENTRY_V2 !== "true" || authProviderMode() === "legacy") {
    return failure("unavailable", 404);
  }
  const origin = serviceBaseUrl("identity");
  if (!origin) return failure("unavailable", 503);
  return requireIdentityAccess(req, target, buildUpstreamUrl(origin, target.split("/"), ""));
}

// The fixed target is selected above. Protected operations send the native
// session proof to the identity service for authentication and authorization.
// An invitation preview sends only its token for recipient-scoped validation.
async function requireIdentityAccess(req: Request, target: string, upstreamUrl: string) {
  const proof = req.headers.get("authorization");
  const headers = new Headers();
  if (target !== "/api/auth/invitations/context") {
    if (!proof || !/^Bearer [^\s]{1,16384}$/i.test(proof)) return failure("sign_in_required", 401);
    headers.set("authorization", proof);
  }
  const ip = clientIpFromHeaders(req.headers);
  if (ip !== "unknown") headers.set("x-forwarded-for", ip);
  let body: string | undefined;
  if (req.method === "POST") {
    if (Number(req.headers.get("content-length")) > 2048) return failure("invalid_input", 413);
    try {
      const data = await req.json();
      // Only the declared body fields can leave this host. No caller-supplied identity or destination URL.
      const fields = target === contact + "/phone" ? ["phoneNumber"] :
        target === contact + "/phone/confirm" ? ["challengeId", "code"] : ["token"];
      if (!data || !fields.every(k => typeof data[k] === "string" && data[k].length > 0 && data[k].length <= 512)) {
        return failure("invalid_input", 400);
      }
      body = JSON.stringify(Object.fromEntries(fields.map(k => [k, data[k]])));
      headers.set("content-type", "application/json");
    } catch { return failure("invalid_input", 400); }
  }
  try {
    const upstream = await fetch(upstreamUrl, {
      method: req.method, headers, body, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(12_000),
    });
    const outgoing = new Headers(privateHeaders);
    outgoing.set("content-type", "application/json");
    const retryAfter = upstream.headers.get("retry-after");
    if (retryAfter && /^\d+$/.test(retryAfter)) outgoing.set("retry-after", retryAfter);
    return new Response(await upstream.text(), { status: upstream.status, headers: outgoing });
  } catch { return failure("identity_temporarily_unavailable", 503); }
}

export { forward as GET, forward as POST, forward as DELETE };
