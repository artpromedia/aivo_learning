export interface SupportReadRequest {
  method: string;
  path: string;
  service: string;
}

/** Only explicitly integrated read surfaces accept a support bearer. */
export function supportReadRequestAllowed(
  request: SupportReadRequest,
): boolean {
  const path = request.path.split("?")[0];
  if (/[\\%]/.test(path) || path.includes("..") || path.includes("//"))
    return false;
  if (request.method === "POST")
    return (
      request.service === "identity-svc" && path === "/api/impersonation/stop"
    );
  if (!["GET", "HEAD"].includes(request.method)) return false;
  if (/\/(?:exports?|download|secrets?|tokens?|password)(?:\/|$)/i.test(path))
    return false;
  // HTTP GET alone is not proof of a read: planning/generation routes
  // may write state. Admit only inspected retrieval handlers.
  const uuid =
    "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}";
  if (request.service === "family-svc")
    return (
      path === "/api/family/learners" ||
      new RegExp(
        `^/api/family/learners/${uuid}/(?:detail|sessions|mastery|activity)$`,
      ).test(path)
    );
  if (request.service === "learning-svc")
    return new RegExp(`^/api/learning/progress/${uuid}$`).test(path);
  if (request.service === "identity-svc")
    return [
      "/api/users/learners",
      "/api/users/me",
      "/api/impersonation/active",
    ].includes(path);
  return false;
}

export class SupportReadUnavailable extends Error {
  statusCode = 503;
  code = "support_verifier_unavailable";
}

export async function verifySupportRead(
  token: string,
  request?: SupportReadRequest,
): Promise<void> {
  if (!request || !supportReadRequestAllowed(request))
    throw new Error("support_request_not_authorized");
  const base = process.env.IDENTITY_SVC_URL?.replace(/\/+$/, "");
  const key =
    process.env.INTERNAL_SERVICE_KEY || process.env.INTERNAL_SERVICE_TOKEN;
  if (!base || !key)
    throw new SupportReadUnavailable("Support verification is unconfigured");
  let response: Response;
  try {
    response = await fetch(base + "/internal/impersonation/verify", {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "x-internal-key": key,
      },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(3000),
      redirect: "error",
    });
  } catch {
    throw new SupportReadUnavailable("Support verification is unavailable");
  }
  if (response.status >= 500)
    throw new SupportReadUnavailable("Support verification is unavailable");
  const result = await response.json().catch(() => null);
  if (!response.ok || result?.valid !== true)
    throw new Error("support_session_inactive");
}
