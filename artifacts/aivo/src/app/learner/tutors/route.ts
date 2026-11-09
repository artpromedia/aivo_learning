import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";

/**
 * W6 §9 target-route alias: /learner/tutors[?all=1] → the canonical
 * discovery route /learner/stages (route-migration-map.md row 2), preserving
 * the ?all=1 full-catalog view.
 */
export function GET(req: NextRequest): never {
  const all = req.nextUrl.searchParams.get("all");
  redirect(all ? `/learner/stages?all=${encodeURIComponent(all)}` : "/learner/stages");
}
