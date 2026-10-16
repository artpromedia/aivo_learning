/**
 * F1 — content serving quarantine (docs/product-success/feature-contracts.md#f1).
 *
 * A quarantine names a scope (served content version digest, generated
 * script, template, item, rubric or scorer version) that must not be served
 * to NEW sessions and that resumed / offline clients must revalidate before
 * their scoring evidence is accepted. It is a server-side gate: nothing here
 * can erase content a client already displayed — the revalidation answer
 * tells the client what to do with saved work (`savedWorkPolicy`).
 */
import { and, eq, inArray, or, sql } from "drizzle-orm";
import { contentServingQuarantines } from "@aivo/db";

export interface QuarantineProbe {
  contentVersion?: string | null;
  generatedScriptId?: string | null;
  templateId?: string | null;
  rubricVersion?: string | null;
  scorerVersion?: string | null;
  itemIds?: readonly string[] | null;
}

export interface ActiveQuarantine {
  id: string;
  incidentId: string;
  scopeKind: string;
  scopeValue: string;
  replacementRef: Record<string, unknown> | null;
  savedWorkPolicy: string;
  reason: string;
  createdAt: Date;
}

function pairs(probe: QuarantineProbe): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  if (probe.contentVersion) out.push(["content_version", probe.contentVersion]);
  if (probe.generatedScriptId) out.push(["generated_script", probe.generatedScriptId]);
  if (probe.templateId) out.push(["template", probe.templateId]);
  if (probe.rubricVersion) out.push(["rubric_version", probe.rubricVersion]);
  if (probe.scorerVersion) out.push(["scorer_version", probe.scorerVersion]);
  for (const itemId of probe.itemIds ?? []) if (itemId) out.push(["item", itemId]);
  return out;
}

/** Every ACTIVE quarantine matching any scope of the probe (empty = serving allowed). */
export async function activeQuarantinesFor(db: any, probe: QuarantineProbe): Promise<ActiveQuarantine[]> {
  const scopes = pairs(probe);
  if (scopes.length === 0) return [];
  const wanted = new Set(scopes.map(([k, v]) => `${k}\u0000${v}`));
  const rows: unknown[] = await db
    .select()
    .from(contentServingQuarantines)
    .where(
      and(
        eq(contentServingQuarantines.status, "active"),
        or(
          ...scopes.map(([kind, value]) =>
            and(eq(contentServingQuarantines.scopeKind, kind), eq(contentServingQuarantines.scopeValue, value)),
          ),
        ),
      ),
    );
  // Shape-check every row: only a genuine active quarantine row for one of the
  // probed scopes counts (a malformed row can never block serving by accident).
  return (Array.isArray(rows) ? rows : [])
    .filter(
      (r): r is typeof contentServingQuarantines.$inferSelect =>
        !!r &&
        typeof (r as { scopeKind?: unknown }).scopeKind === "string" &&
        typeof (r as { scopeValue?: unknown }).scopeValue === "string" &&
        typeof (r as { incidentId?: unknown }).incidentId === "string" &&
        (r as { status?: unknown }).status === "active" &&
        wanted.has(`${(r as { scopeKind: string }).scopeKind}\u0000${(r as { scopeValue: string }).scopeValue}`),
    )
    .map(toActive);
}

function toActive(r: typeof contentServingQuarantines.$inferSelect): ActiveQuarantine {
  return {
    id: r.id,
    incidentId: r.incidentId,
    scopeKind: r.scopeKind,
    scopeValue: r.scopeValue,
    replacementRef: (r.replacementRef as Record<string, unknown> | null) ?? null,
    savedWorkPolicy: r.savedWorkPolicy,
    reason: r.reason,
    createdAt: r.createdAt,
  };
}

export interface RevalidationAnswer {
  contentVersion: string;
  /** serving | quarantined */
  status: "serving" | "quarantined";
  incidentId?: string;
  savedWorkPolicy?: string;
  replacementRef?: Record<string, unknown> | null;
  /** Human-safe, child-neutral note for the client UI. */
  note?: string;
}

/**
 * Batch revalidation for resumed / offline clients. Unknown versions are
 * answered `serving` (they are not quarantined); a client that has never
 * had the version issued cannot submit evidence against it anyway — the
 * completion contract refuses STALE_CONTENT_VERSION.
 */
export async function revalidateContentVersions(
  db: any,
  versions: readonly string[],
): Promise<{ asOf: string; results: RevalidationAnswer[] }> {
  const unique = [...new Set(versions.filter((v) => typeof v === "string" && v.length > 0))];
  const asOf = new Date().toISOString();
  if (unique.length === 0) return { asOf, results: [] };
  const rows = await db
    .select()
    .from(contentServingQuarantines)
    .where(
      and(
        eq(contentServingQuarantines.status, "active"),
        eq(contentServingQuarantines.scopeKind, "content_version"),
        inArray(contentServingQuarantines.scopeValue, unique),
      ),
    );
  const byVersion = new Map<string, ActiveQuarantine>();
  for (const r of rows) byVersion.set(r.scopeValue, toActive(r));
  return {
    asOf,
    results: unique.map((contentVersion) => {
      const q = byVersion.get(contentVersion);
      if (!q) return { contentVersion, status: "serving" as const };
      return {
        contentVersion,
        status: "quarantined" as const,
        incidentId: q.incidentId,
        savedWorkPolicy: q.savedWorkPolicy,
        replacementRef: q.replacementRef,
        note: "This activity was updated. Your saved work is kept; scoring resumes on the corrected version.",
      };
    }),
  };
}

/** Count of active quarantines — operational gauge. */
export async function activeQuarantineCount(db: any): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(contentServingQuarantines)
    .where(eq(contentServingQuarantines.status, "active"));
  return Number(row?.n ?? 0);
}
