import { NextResponse } from "next/server";
import { authorize, fail, ok } from "@/server/core/http";
import { getServiceSession, mintServiceToken } from "@/lib/services/auth";
import { serviceBaseUrl } from "@/lib/services/registry";

export async function governanceDeletion(
  method: "GET" | "POST" | "DELETE",
  subject?: string,
  body?: unknown,
) {
  const auth = await authorize("learn:participate");
  if (auth instanceof NextResponse) return auth;
  if (auth.actor.role === "learner" || (subject && auth.actor.role !== "parent")) {
    return fail("FORBIDDEN", "Only the account owner can manage this request.", 403);
  }
  const base = serviceBaseUrl("governance");
  if (!base) return fail("PRIVACY_UNAVAILABLE", "The privacy service is unavailable.", 503);
  const session = await getServiceSession();
  const token = session && (session.accessToken || (await mintServiceToken(session)));
  if (!token) return fail("UNAUTHENTICATED", "Please sign in again.", 401);
  const path = "/api/governance/family-deletion" + (subject ? "/" + encodeURIComponent(subject) : "");
  try {
    const upstream = await fetch(base + path, {
      method,
      cache: "no-store",
      headers: { "content-type": "application/json", authorization: "Bearer " + token },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(8000),
    });
    if (!upstream.ok) {
      const code = (await upstream.json().catch(() => null))?.error;
      const message =
        code === "verified_account_required"
          ? "Verify your account email before requesting deletion."
          : upstream.status === 404
            ? "Learner or request not found."
            : upstream.status === 409
              ? "This request can no longer be cancelled or changed."
              : upstream.status >= 500
                ? "The privacy service is temporarily unavailable."
                : "This request could not be authorized.";
      return fail(typeof code === "string" ? code : "PRIVACY_REQUEST_FAILED", message, upstream.status);
    }
    return ok(await upstream.json());
  } catch {
    return fail("PRIVACY_UNAVAILABLE", "The privacy service is temporarily unavailable.", 503);
  }
}
