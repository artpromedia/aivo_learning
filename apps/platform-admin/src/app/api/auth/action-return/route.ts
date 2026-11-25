import { NextRequest } from "next/server";
import { randomBytes } from "node:crypto";
import { readWorkforceSession } from "@/lib/auth/session";
export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  const state = req.nextUrl.searchParams.get("state"),
    code = req.nextUrl.searchParams.get("code");
  const nonce = randomBytes(24).toString("base64");
  const headers = {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "no-store",
    "referrer-policy": "no-referrer",
    "content-security-policy": `default-src 'none'; script-src 'nonce-${nonce}'; frame-ancestors 'none'; base-uri 'none'`,
  };
  if (!state || !/^[a-f0-9-]{36}$/i.test(state))
    return new Response("Verification expired.", { status: 400, headers });
  let message: Record<string, string> = { failed: "yes" };
  const staff = await readWorkforceSession();
  if (staff?.accessToken && code && process.env.IDENTITY_SVC_URL) {
    try {
      const result = await fetch(
        new URL(
          "/api/staff/v1/auth/action-verification/finish",
          process.env.IDENTITY_SVC_URL,
        ),
        {
          method: "POST",
          cache: "no-store",
          redirect: "error",
          signal: AbortSignal.timeout(12000),
          headers: {
            "content-type": "application/json",
            authorization: "Bearer " + staff.accessToken,
          },
          body: JSON.stringify({ state, code }),
        },
      );
      if (result.ok) {
        const { stepUpHandle, boundActionHash } = await result.json();
        if (
          /^[a-f0-9-]{36}$/i.test(stepUpHandle) &&
          /^[a-f0-9]{64}$/.test(boundActionHash)
        )
          message = { handle: stepUpHandle, hash: boundActionHash };
      }
    } catch {
      /* The opener shows a verification failure and retains no proof. */
    }
  }
  return new Response(
    `<!doctype html><html lang="en"><meta charset="utf-8"><title>Staff verification</title>
  <p>${message.handle ? "Verification complete." : "Verification could not be completed."} Return to the staff console.</p>
  <script nonce="${nonce}">history.replaceState(null,"",location.pathname);const ch=new BroadcastChannel("workforce-action-${state}");
  ch.postMessage(${JSON.stringify(message)});ch.close();</script></html>`,
    { headers },
  );
}
