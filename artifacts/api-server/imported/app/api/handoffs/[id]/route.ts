import { ok, fail } from "@/server/core/http";
import { readHandoff } from "@/server/services/handoffs";
import { handoffRoute, requireHandoffStaff } from "@/server/services/handoffs/http";

export const GET = (_request: Request, context: { params: Promise<{ id: string }> }) => handoffRoute(async () => {
  const auth = await requireHandoffStaff();
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  const handoff = await readHandoff(auth.actor, id);
  const response = handoff ? ok({ handoff }) : fail("handoff_not_found", "Handoff not found", 404);
  response.headers.set("cache-control", "no-store");
  return response;
});
