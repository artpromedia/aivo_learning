import { parseAccountDeletion } from "@/lib/api/account-deletion";
import { validLearnerDeletion } from "@/lib/api/learner-deletion";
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
      headers: {
        authorization: "Bearer " + token,
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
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
    const data: unknown = await upstream.json();
    // A successful POST triggers local analytics cleanup. Check the actual
    // receipt before passing a success response to the caller.
    const result = { status: "success", data } as const;
    const valid = subject
      ? validLearnerDeletion(data, method, subject)
      : (method === "GET" ? parseAccountDeletion(result, "GET") : parseAccountDeletion(result, method)).status === "success";
    if (!valid) return fail("PRIVACY_BAD_RECEIPT", "The privacy service returned an invalid receipt.", 502);
    return ok(data);
  } catch {
    return fail("PRIVACY_UNAVAILABLE", "The privacy service is temporarily unavailable.", 503);
  }
}
