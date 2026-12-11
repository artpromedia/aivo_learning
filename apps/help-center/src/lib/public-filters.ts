import type { HelpAudience } from "@/content/types";

/** These are relevance filters only. The viewer remains anonymous. */
export const HELP_ROLES = [
  "parent", "learner", "teacher", "therapist", "caregiver",
  "school_admin", "district_admin", "sped_lead",
] as const satisfies readonly HelpAudience[];

export type HelpRole = (typeof HELP_ROLES)[number];

export function publicRole(input: unknown): HelpRole | undefined {
  return HELP_ROLES.find((role) => role === input);
}

export function queryText(input: unknown): string {
  return typeof input === "string" ? input.trim().slice(0, 200) : "";
}

export function searchParamsFor(q: string, audience?: HelpRole, category?: string): URLSearchParams {
  const params = new URLSearchParams({ q: queryText(q) });
  if (audience) params.set("audience", audience);
  if (category) params.set("category", category);
  return params;
}
