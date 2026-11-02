import { ok, fail } from "@/server/core/http";
import { readHandoff } from "@/server/services/handoffs";
import { handoffRoute } from "@/server/services/handoffs/http";

export const GET = (_request: Request, context: { params: Promise<{ id: string }> }) => handoffRoute(async (actor) => {
  const { id } = await context.params;
  const handoff = await readHandoff(actor, id);
  const response = handoff ? ok({ handoff }) : fail("handoff_not_found", "Handoff not found", 404);
  response.headers.set("cache-control", "no-store");
  return response;
});
