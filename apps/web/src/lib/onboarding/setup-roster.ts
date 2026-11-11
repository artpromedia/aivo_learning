/**
 * Which learner the family setup home is for (Station 1A).
 *
 * The parent's scoped roster decides, never a guess: a supplied target must be
 * on that roster, and with no target the parent picks — even a single child is
 * offered, never silently chosen. An unreadable roster is "unavailable", which
 * is a different state from an empty one.
 */
import type { Result } from "@/lib/contracts/types";

export interface SetupRosterChild {
  id: string;
  name: string;
}

export type SetupRoster =
  | { kind: "loading" }
  | { kind: "unavailable" }
  | { kind: "empty" }
  | { kind: "ready"; children: SetupRosterChild[] };

export function setupRosterFrom(
  result: Result<ReadonlyArray<{ id: string; firstName?: string | null }> | null | undefined>,
): SetupRoster {
  if (result.status === "loading") return { kind: "loading" };
  if (result.status !== "success" || !Array.isArray(result.data)) return { kind: "unavailable" };
  const children = result.data
    .filter((l) => typeof l.id === "string" && l.id.length > 0)
    .map((l) => ({ id: l.id, name: (l.firstName ?? "").trim() }));
  return children.length === 0 ? { kind: "empty" } : { kind: "ready", children };
}

export type SetupTarget =
  /** The roster is still loading or unreadable; a supplied target keeps its own projection read. */
  | { kind: "pending" }
  | { kind: "choose"; children: SetupRosterChild[] }
  | { kind: "resolved"; child: SetupRosterChild; siblings: SetupRosterChild[] }
  /** A supplied learner that is not on this parent's roster — never swapped for another child. */
  | { kind: "notOnRoster"; targetId: string; children: SetupRosterChild[] };

export function resolveSetupTarget(roster: SetupRoster, targetId: string): SetupTarget {
  if (roster.kind === "empty" && targetId) return { kind: "notOnRoster", targetId, children: [] };
  if (roster.kind !== "ready") return { kind: "pending" };
  if (!targetId) return { kind: "choose", children: roster.children };
  const child = roster.children.find((c) => c.id === targetId);
  if (!child) return { kind: "notOnRoster", targetId, children: roster.children };
  return { kind: "resolved", child, siblings: roster.children.filter((c) => c.id !== targetId) };
}

export function setupHomeHref(child: SetupRosterChild): string {
  const q = new URLSearchParams({ learnerId: child.id });
  if (child.name) q.set("name", child.name);
  return `/onboarding/setup?${q.toString()}`;
}
