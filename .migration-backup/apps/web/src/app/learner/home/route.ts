import { redirect } from "next/navigation";

/**
 * W6 §9 target-route alias: the handoff names /learner/home; the canonical
 * production home stays /learner (route-migration-map.md row 1).
 */
export function GET(): never {
  redirect("/learner");
}
