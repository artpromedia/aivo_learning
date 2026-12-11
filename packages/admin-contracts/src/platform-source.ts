/** Platform wire format. Preserve owner timestamps separately from request time. */
import { z } from "zod";
import type { AdminReadState } from "./dashboard.js";
import { isReadable } from "./provenance.js";

export const platformSourceStateSchema = z.enum([
  "ok",
  "empty",
  "stale",
  "partial",
  "estimated",
  "not_configured",
  "permission_limited",
  "unavailable",
] satisfies [AdminReadState, ...AdminReadState[]]);

export const instant = z
  .string()
  .datetime({ offset: true })
  .refine((t) => Number.isFinite(Date.parse(t)));
export const sourceKey = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,95}$/);
export const pageCursor = z.string().min(1).max(512).regex(/^\S+$/);
export const quantity = z.number().int().nonnegative().safe();

// Only decimal query strings and numbers are limits. Never coerce arrays or booleans.
export function pageLimit(fallback: number, max: number) {
  return z
    .union([
      z.number(),
      z
        .string()
        .regex(/^[1-9]\d{0,2}$/)
        .transform(Number),
    ])
    .pipe(z.number().int().min(1).max(max))
    .default(fallback);
}

const metadata = z
  .object({
    state: platformSourceStateSchema,
    source: sourceKey,
    readAt: instant,
    sourceAsOf: instant.nullable(),
    missingSources: z.array(sourceKey).max(32),
    reasonCode: sourceKey.nullable(),
  })
  .strict();

export type PlatformSource<T> = z.infer<typeof metadata> & { data: T | null };

/**
 * Singletons use null for confirmed absence. Lists and counts require the
 * explicit empty payload their owner supplies. Unreadable data is always null.
 * Authorization, source attribution and freshness thresholds live with owners.
 */
export function platformEnvelope<T extends z.ZodTypeAny>(
  payload: T,
  isEmpty?: (data: z.output<T>) => boolean,
) {
  return metadata.extend({ data: payload.nullable() }).superRefine((value, ctx) => {
    const { state, data, sourceAsOf, readAt, reasonCode, missingSources } = value;
    const issue = (message: string) => ctx.addIssue({ code: "custom", message });
    if (!isReadable(state)) {
      if (data !== null || !reasonCode) issue("Unreadable sources require null data and a reason");
    } else if (data == null) {
      if (state !== "empty" || isEmpty || data !== null) issue("Missing readable payload");
    } else if (state === "empty" && !isEmpty?.(data)) {
      issue("Empty state conflicts with observed data");
    } else if (state === "ok" && isEmpty?.(data)) {
      issue("Use empty for a verified empty result");
    }
    if (sourceAsOf && Date.parse(sourceAsOf) > Date.parse(readAt))
      issue("Source timestamp follows read time");
    if (state === "stale" && !sourceAsOf) issue("Stale source requires its timestamp");
    if (state === "partial" && !missingSources.length) issue("Partial source must name the gap");
    if (missingSources.length && (state === "ok" || state === "empty")) issue("Incomplete source");
    if (state === "estimated" && !reasonCode) issue("Estimate requires a method code");
  });
}

export function pageEnvelope<T extends z.ZodTypeAny>(item: T, max: number, cursor = pageCursor) {
  return platformEnvelope(
    z
      .object({
        items: z.array(item).max(max),
        nextCursor: cursor.nullable(),
      })
      .strict()
      .refine((v) => v.items.length > 0 || v.nextCursor === null),
    (v) => v.items.length === 0,
  );
}
