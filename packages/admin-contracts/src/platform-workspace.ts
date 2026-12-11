/** B3. Session-owned views only. Owners must allowlist surface fields and reauthorize all references. */
import { z } from "zod";
import { pageEnvelope, platformEnvelope, pageLimit } from "./platform-source.js";
import { platformOperationEvidenceSchema } from "./platform-operation.js";
import { recordRef, searchCursor, platformSearchKindSchema } from "./platform-search.js";

const Key = z.string().regex(/^[a-zA-Z][a-zA-Z0-9_.-]{0,63}$/);
export const platformViewListQuerySchema = z
  .object({ surface: Key.optional(), cursor: searchCursor.optional(), limit: pageLimit(25, 50) })
  .strict();
export const platformWorkspaceQuerySchema = platformViewListQuerySchema.pick({ surface: true });
const Scalar = z.union([Key, z.number().finite(), z.boolean()]);
const Filter = z
  .object({
    field: Key,
    op: z.enum(["eq", "neq", "contains", "gt", "lt", "gte", "lte", "in", "between"]),
    value: z.union([
      Scalar,
      z
        .array(z.union([Key, z.number().finite()]))
        .min(1)
        .max(20),
    ]),
  })
  .strict()
  .refine((v) =>
    v.op === "between"
      ? Array.isArray(v.value) && v.value.length === 2
      : v.op === "in"
        ? Array.isArray(v.value)
        : !Array.isArray(v.value),
  );
export const platformSavedViewSchema = z
  .object({
    id: z.string().uuid().optional(),
    surface: Key,
    label: z
      .string()
      .trim()
      .min(1)
      .max(80)
      .regex(/^[^<>@:/\\\p{Cc}]+$/u),
    visibility: z.literal("private"),
    columns: z
      .array(Key)
      .max(40)
      .refine((keys) => new Set(keys).size === keys.length),
    query: z
      .object({
        pageSize: z.union([z.literal(25), z.literal(50), z.literal(100)]),
        sort: z
          .object({ columnKey: Key, dir: z.enum(["asc", "desc"]) })
          .strict()
          .nullable(),
        filters: z.array(Filter).max(12),
        search: z.literal(""),
        tab: z.union([Key, z.literal("")]),
      })
      .strict(),
  })
  .strict();
export const platformStoredViewSchema = platformSavedViewSchema.extend({
  id: z.string().uuid(),
  revision: z.number().int().positive().safe(),
});
export const platformPreferencesSchema = z
  .object({
    density: z.enum(["dense", "comfortable"]),
    theme: z.literal("light"),
    trackRecent: z.boolean().default(false),
  })
  .strict();
const LinkRef = z.object({ kind: platformSearchKindSchema.exclude(["learner"]), ref: recordRef }).strict();
export const platformWorkspaceEditSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("preferences"), value: platformPreferencesSchema }).strict(),
  z.object({ action: z.literal("pin"), target: LinkRef, pinned: z.boolean() }).strict(),
  z.object({ action: z.literal("recent"), target: LinkRef }).strict(),
  z.object({ action: z.literal("clear") }).strict(),
]);
export const platformDeleteViewSchema = z.object({ viewId: z.string().uuid() }).strict();
export const platformViewsSchema = pageEnvelope(platformStoredViewSchema, 50, searchCursor);
const links = platformEnvelope(
  z
    .array(LinkRef)
    .max(20)
    .refine((rows) => new Set(rows.map((row) => row.kind + ":" + row.ref)).size === rows.length),
  (rows) => !rows.length,
);
export const platformWorkspaceSchema = z
  .object({ preferences: platformEnvelope(platformPreferencesSchema), pins: links, recents: links })
  .strict()
  .refine(
    (v) =>
      !v.recents.data?.length || (v.preferences.state === "ok" && v.preferences.data?.trackRecent === true),
  );
export const platformWorkspaceChangeSchema = z
  .object({
    id: recordRef,
    revision: z.number().int().positive().safe(),
    receipt: platformOperationEvidenceSchema.extend({
      actionKey: z.enum([
        "workspace.view.save",
        "workspace.view.remove",
        "workspace.preferences.set",
        "workspace.pin.set",
        "workspace.recent.record",
        "workspace.recent.clear",
      ]),
    }),
  })
  .strict();

export type PlatformViewListQuery = z.infer<typeof platformViewListQuerySchema>;
export type PlatformWorkspaceQuery = z.infer<typeof platformWorkspaceQuerySchema>;
export type PlatformSavedView = z.infer<typeof platformSavedViewSchema>;
export type PlatformStoredView = z.infer<typeof platformStoredViewSchema>;
export type PlatformPreferences = z.infer<typeof platformPreferencesSchema>;
export type PlatformWorkspaceEdit = z.infer<typeof platformWorkspaceEditSchema>;
export type PlatformDeleteView = z.infer<typeof platformDeleteViewSchema>;
export type PlatformViews = z.infer<typeof platformViewsSchema>;
export type PlatformWorkspace = z.infer<typeof platformWorkspaceSchema>;
export type PlatformWorkspaceChange = z.infer<typeof platformWorkspaceChangeSchema>;

/** No surface derives a storage grant from the wire schema. The owner supplies
 * the permitted field/operator/value combinations for the current assignment. */
export function platformSavedViewFor(policy: {
  surface: string;
  columns: readonly string[];
  tabs: readonly string[];
  allowsFilter: (filter: PlatformSavedView["query"]["filters"][number]) => boolean;
}) {
  return platformSavedViewSchema.refine(
    ({ surface, columns, query }) =>
      surface === policy.surface &&
      columns.every((key) => policy.columns.includes(key)) &&
      (!query.sort || policy.columns.includes(query.sort.columnKey)) &&
      (!query.tab || policy.tabs.includes(query.tab)) &&
      query.filters.every((filter) => policy.allowsFilter(filter)),
  );
}
