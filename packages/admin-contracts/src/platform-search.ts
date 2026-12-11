/** B1. The owner must intersect permissions, case mandates and destinations before querying. */
import { z } from "zod";
import { isSafeRecordId, recordHref, safeReturnPath } from "./record-links.js";
import { platformEnvelope } from "./platform-source.js";

export const platformSearchKindSchema = z.enum([
  "tenant",
  "learner",
  "operator",
  "case",
  "account",
  "invoice",
  "job",
  "operation",
  "audit",
]);
export type PlatformSearchKind = z.infer<typeof platformSearchKindSchema>;
export const recordRef = z.string().refine(isSafeRecordId);
export const searchCursor = z.string().min(1).max(1024).regex(/^\S+$/);
export const platformSearchBodySchema = z
  .object({
    q: z.string().trim().min(2).max(128),
    kinds: z.array(platformSearchKindSchema).min(1).max(9),
    tenantId: z.string().uuid().optional(),
    caseRef: recordRef.optional(),
    reasonRef: recordRef.optional(),
    cursor: searchCursor.optional(),
    limit: z.number().int().min(1).max(25).default(15),
  })
  .strict()
  .refine((v) => new Set(v.kinds).size === v.kinds.length)
  .refine((v) =>
    v.kinds.includes("learner")
      ? v.kinds.length === 1 && z.string().uuid().safeParse(v.q).success && !!v.caseRef && !!v.reasonRef
      : v.caseRef === undefined && v.reasonRef === undefined,
  );

// Never infer a destination from a kind. Add an entry only once that console
// can reauthorize and resolve a single opaque reference.
const consoles: Partial<Record<PlatformSearchKind, string>> = {
  tenant: "/platform/tenants",
  operator: "/platform/access",
  case: "/platform/support",
};
const hit = z
  .object({
    ref: recordRef,
    label: z.string().trim().min(1).max(120),
    href: z.string().refine((p) => safeReturnPath(p, ["/platform"]) === p),
  })
  .strict();
const group = z
  .object({
    kind: platformSearchKindSchema,
    result: platformEnvelope(z.array(hit).max(25), (rows) => !rows.length),
  })
  .strict()
  .refine(({ kind, result }) => {
    const rows = result.data ?? [];
    const path = consoles[kind];
    return (
      new Set(rows.map((row) => row.ref)).size === rows.length &&
      rows.every((row) => path !== undefined && row.href === recordHref(path, row.ref))
    );
  });

export const platformSearchResultSchema = z
  .object({
    groups: z.array(group).max(9),
    nextCursor: searchCursor.nullable(),
  })
  .strict()
  .refine((v) => {
    const count = v.groups.reduce((n, g) => n + (g.result.data?.length ?? 0), 0);
    return (
      new Set(v.groups.map((g) => g.kind)).size === v.groups.length &&
      count <= 25 &&
      (count > 0 || v.nextCursor === null)
    );
  });

export type PlatformSearchBody = z.infer<typeof platformSearchBodySchema>;
export type PlatformSearchResult = z.infer<typeof platformSearchResultSchema>;
export function platformSearchResultFor(query: PlatformSearchBody, allowed: readonly PlatformSearchKind[]) {
  return platformSearchResultSchema.refine(
    (v) =>
      v.groups.every((g) => allowed.includes(g.kind) && query.kinds.includes(g.kind)) &&
      v.groups.reduce((n, g) => n + (g.result.data?.length ?? 0), 0) <= query.limit,
  );
}
