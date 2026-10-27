import { createHash } from "node:crypto";
import { and, gt, lt, or, sql, type SQL } from "drizzle-orm";
import type { RoleTask, RoleTaskKind, RoleTaskRole } from "@aivo/role-tasks";

export interface TaskPosition { id: string; at?: string }
export interface TaskPageContext { pageSize: number; after?: TaskPosition }
export class RoleTaskInputError extends Error {
  constructor(public readonly code: string, public readonly statusCode: 400 | 403 | 503 = 400) { super(code); }
}

export function taskCursorScope(input: { role: RoleTaskRole; tenantId: string; viewerUserId: string; learnerId?: string; daySignature?: string }): string {
  return createHash("sha256").update(JSON.stringify([input.role, input.tenantId, input.viewerUserId, input.learnerId ?? null, input.daySignature ?? null])).digest("hex");
}

/** A cursor is a position, never authority. Every page reruns current authorization. */
export function encodeTaskCursor(scope: string, kind: RoleTaskKind, after: TaskPosition): string {
  return Buffer.from(JSON.stringify({ v: 1, scope, kind, after })).toString("base64url");
}

export function decodeTaskCursor(cursor: string, scope: string, kind?: RoleTaskKind): { kind: RoleTaskKind; after: TaskPosition } {
  try {
    if (cursor.length > 2048 || !/^[A-Za-z0-9_-]+$/.test(cursor)) throw new Error();
    const value = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
    if (value.v !== 1 || value.scope !== scope || value.kind !== kind || !value.after ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value.after.id) ||
        (value.after.at !== undefined && (typeof value.after.at !== "string" || !Number.isFinite(Date.parse(value.after.at))))) throw new Error();
    return { kind: value.kind, after: { id: value.after.id, ...(value.after.at === undefined ? {} : { at: value.after.at }) } };
  } catch { throw new RoleTaskInputError("invalid_task_cursor"); }
}

/** Driver Date values retain milliseconds, so order and compare at that exact
 * precision too. Raw Postgres microseconds must never duplicate/skip a cursor row. */
export function taskSortTime(column: any): SQL {
  return sql`floor(extract(epoch from ${column}) * 1000)`;
}

/** Tuple keyset ordering survives removal/completion of earlier rows. */
export function taskAfter(ctx: TaskPageContext, idColumn: any, timeColumn?: any, descending = false): SQL | undefined {
  if (!ctx.after) return undefined;
  const compare = descending ? lt : gt;
  if (!timeColumn) return compare(idColumn, ctx.after.id);
  if (!ctx.after.at) throw new RoleTaskInputError("invalid_task_cursor");
  const value = taskSortTime(timeColumn);
  const at = sql`${Date.parse(ctx.after.at)}::numeric`;
  return or(descending ? sql`${value} < ${at}` : sql`${value} > ${at}`, and(sql`${value} = ${at}`, compare(idColumn, ctx.after.id)));
}

/**
 * Page candidates before eligibility/measurement filtering. An empty filtered
 * page may still have a continuation; it never proves there is no work.
 */
export function taskPage<T>(ctx: TaskPageContext, rows: T[], map: (row: T) => RoleTask | null, position: (row: T) => TaskPosition): { tasks: RoleTask[]; next?: TaskPosition } {
  const selected = rows.slice(0, ctx.pageSize);
  return {
    tasks: selected.flatMap((row) => { const task = map(row); return task ? [task] : []; }),
    ...(rows.length > ctx.pageSize && selected.length ? { next: position(selected[selected.length - 1]) } : {}),
  };
}
