import { ok, fail } from "@/server/core/http";
import { NextResponse } from "next/server";
import { readHandoff } from "@/server/services/handoffs";
import { authorizeHandoffStaff, handoffRoute } from "@/server/services/handoffs/http";

export const GET = (_request: Request, context: { params: Promise<{ id: string }> }) => handoffRoute(async () => {
  const auth = await authorizeHandoffStaff();
  if (auth instanceof NextResponse) return auth;
  const { id } = await context.params;
  const handoff = await readHandoff(auth.actor, id);
  const response = handoff ? ok({ handoff }) : fail("handoff_not_found", "Handoff not found", 404);
  response.headers.set("cache-control", "no-store");
  return response;
});
