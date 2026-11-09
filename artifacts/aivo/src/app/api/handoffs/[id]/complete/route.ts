import { ok, fail } from "@/server/core/http";
import { completeHandoff } from "@/server/services/handoffs";
import { handoffRoute, requireHandoffStaff } from "@/server/services/handoffs/http";

export const POST = (_request: Request, context: { params: Promise<{ id: string }> }) => handoffRoute(async () => {
  const auth = await requireHandoffStaff();
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  const handoff = await completeHandoff(auth.actor, id);
  if (!handoff) return fail("handoff_not_found", "Handoff not found", 404);
  if (handoff.status === "expired") return fail("handoff_expired", "Handoff expired", 409);
  return ok({ handoff });
});
