import { ok, fail } from "@/server/core/http";
import { NextResponse } from "next/server";
import { createHandoff } from "@/server/services/handoffs";
import { handoffRoute, requireHandoffStaff } from "@/server/services/handoffs/http";

export const POST = (request: Request) => handoffRoute(async () => {
  const auth = await requireHandoffStaff();
  if ("response" in auth) return auth.response;
  let body: unknown;
  try { body = await request.json(); } catch { return fail("invalid_destination", "Invalid destination", 400); }
  const destination = body && typeof body === "object" ? (body as Record<string, unknown>).destination : undefined;
  const handoff = await createHandoff(auth.actor, destination);
  if (!handoff) return fail("invalid_destination", "Invalid destination", 400);
  const response = ok({ handoff });
  return new NextResponse(response.body, { status: 201, headers: response.headers });
});
