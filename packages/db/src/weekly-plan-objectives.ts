/**
 * Weekly-plan objective identity and plan precedence — the ONE definition
 * family-svc (writer, `inUse` readback) and learning-svc (resolver, evidence
 * reconciliation) both use, so the two services can never disagree about
 * which objective a completion belongs to or which plan is being served.
 *
 * Identity rule (SG07): an objective's `id` names its CONTENT, not its
 * position. An unchanged objective keeps its id when it moves; a replaced or
 * reworded objective gets a new id, so evidence earned for the old content
 * stays historical and is never inherited through a shared position.
 */
import { createHash, randomUUID } from "node:crypto";

/** Whitespace/case/compatibility-insensitive form used to compare objective wording. */
export function normalizeWeeklyObjectiveText(text: unknown): string {
  return String(text ?? "")
    .normalize("NFKC")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/** Digest of the normalized wording — the content half of an evidence binding. */
export function weeklyObjectiveContentHash(text: unknown): string {
  return createHash("sha256").update(normalizeWeeklyObjectiveText(text)).digest("hex").slice(0, 32);
}

export interface WeeklyObjectiveIdentityInput {
  id?: unknown;
  text: string;
}

const OBJECTIVE_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Give every objective of the NEXT revision a stable id, reconciling against
 * the PREVIOUS revision's objectives:
 *
 *  - an id the caller echoes back is honoured only when it belongs to the
 *    previous revision AND the wording is unchanged (ids from anywhere else
 *    are ignored, never adopted);
 *  - otherwise an objective whose wording equals a not-yet-claimed previous
 *    objective keeps that objective's id (a reorder, or a legacy client that
 *    resends plain text);
 *  - anything else is new content and gets a fresh id; when the caller named
 *    the previous id it rewrote, that id is recorded as `supersedesId`.
 *
 * `sinceRevision` is the plan revision in which the id's content first
 * appeared; null when that is unknown (an objective that predates ids and
 * was backfilled by migration 0398 — never guessed). `orderIndex` is
 * rewritten to the array position.
 */
export function assignWeeklyObjectiveIds<T extends WeeklyObjectiveIdentityInput>(
  next: ReadonlyArray<T>,
  previous: ReadonlyArray<unknown> | null | undefined,
  revision: number,
  newId: () => string = randomUUID,
): Array<T & { id: string; orderIndex: number; sinceRevision: number | null }> {
  const prev = (Array.isArray(previous) ? previous : [])
    .filter((o): o is Record<string, unknown> => Boolean(o) && typeof o === "object")
    .filter((o) => typeof o.id === "string" && OBJECTIVE_ID_RE.test(o.id as string))
    .map((o) => ({
      id: String(o.id),
      norm: normalizeWeeklyObjectiveText(o.text),
      sinceRevision: Number.isInteger(o.sinceRevision) ? Number(o.sinceRevision) : null,
      supersedesId: typeof o.supersedesId === "string" ? o.supersedesId : undefined,
    }));
  const prevById = new Map(prev.map((o) => [o.id, o]));
  const claimed = new Set<string>();
  const resolved: Array<{ id: string; sinceRevision: number | null; supersedesId?: string } | null> = next.map(
    () => null,
  );

  // An unchanged objective keeps its id, the revision its wording first
  // appeared in, and its own lineage.
  const keep = (p: (typeof prev)[number]) => ({
    id: p.id,
    sinceRevision: p.sinceRevision,
    ...(p.supersedesId ? { supersedesId: p.supersedesId } : {}),
  });

  // Pass 1: echoed ids with unchanged wording.
  next.forEach((o, i) => {
    const echoed = typeof o.id === "string" ? prevById.get(o.id) : undefined;
    if (echoed && !claimed.has(echoed.id) && echoed.norm === normalizeWeeklyObjectiveText(o.text)) {
      claimed.add(echoed.id);
      resolved[i] = keep(echoed);
    }
  });
  // Pass 2: unchanged wording that moved (or arrived without an id).
  next.forEach((o, i) => {
    if (resolved[i]) return;
    const norm = normalizeWeeklyObjectiveText(o.text);
    const hit = prev.find((p) => !claimed.has(p.id) && p.norm === norm);
    if (hit) {
      claimed.add(hit.id);
      resolved[i] = keep(hit);
    }
  });
  // Pass 3: new content.
  next.forEach((o, i) => {
    if (resolved[i]) return;
    const rewritten = typeof o.id === "string" ? prevById.get(o.id) : undefined;
    resolved[i] = {
      id: newId(),
      sinceRevision: revision,
      ...(rewritten ? { supersedesId: rewritten.id } : {}),
    };
  });

  return next.map((o, i) => {
    const { supersedesId: _stale, ...rest } = o as T & { supersedesId?: unknown };
    void _stale;
    return { ...(rest as T), ...resolved[i]!, orderIndex: i };
  });
}

export interface WeeklyPlanPrecedenceInput {
  scopeType: string;
  weekStart: string;
  revision: number;
}

/**
 * Sort order of applicable plans: the closer authority (LEARNER) first, then
 * the latest week start, then the latest revision. The first element is the
 * plan that is served.
 */
export function compareWeeklyPlanPrecedence(a: WeeklyPlanPrecedenceInput, b: WeeklyPlanPrecedenceInput): number {
  if (a.scopeType !== b.scopeType) return a.scopeType === "LEARNER" ? -1 : 1;
  if (a.weekStart !== b.weekStart) return a.weekStart > b.weekStart ? -1 : 1;
  return b.revision - a.revision;
}

/** A plan row can be served on `date` (YYYY-MM-DD): READY, in window, with at least one worded objective. */
export function weeklyPlanServableOn(
  plan: { state?: unknown; weekStart?: unknown; weekEnd?: unknown; objectives?: unknown },
  date: string,
): boolean {
  if (plan.state !== "READY") return false;
  if (typeof plan.weekStart !== "string" || typeof plan.weekEnd !== "string") return false;
  if (plan.weekStart > date || plan.weekEnd < date) return false;
  return (
    Array.isArray(plan.objectives) &&
    plan.objectives.some((o: any) => o && typeof o.text === "string" && o.text.length > 0)
  );
}
