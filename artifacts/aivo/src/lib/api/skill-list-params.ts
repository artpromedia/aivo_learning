/**
 * BK-F2: the query string for the paged adult skill lists (learning-svc
 * mastery-evidence and adaptive-domain skills). Lists are sent as one
 * comma-separated value per filter; empty values are dropped, so an empty
 * query sends nothing and the server keeps its unpaged default.
 */
import type { SkillListQuery } from "./main-brain";

export function skillListParams(query: SkillListQuery & { skill?: string; sort?: string }): URLSearchParams {
  const params = new URLSearchParams();
  const list = (v: string | string[] | undefined) =>
    (Array.isArray(v) ? v : v === undefined ? [] : [v]).map((x) => x.trim()).filter((x) => x.length > 0).join(",");
  if (query.limit !== undefined) params.set("limit", String(query.limit));
  if (query.cursor) params.set("cursor", query.cursor);
  for (const key of ["subject", "subDomain", "grade", "state"] as const) {
    const value = list(query[key] as string | string[] | undefined);
    if (value) params.set(key, value);
  }
  if (query.q && query.q.trim()) params.set("q", query.q.trim());
  if (query.skill) params.set("skill", query.skill);
  if (query.sort) params.set("sort", query.sort);
  return params;
}
