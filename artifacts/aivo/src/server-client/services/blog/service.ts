/** Blog reads via the public API (GET /api/public/blog, /api/public/blog/:slug). */
export type * from "@/server/services/blog/service";
type Svc = typeof import("@/server/services/blog/service");
const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

async function getJson<T>(url: string): Promise<T | null> {
  const res = await fetch(BASE + url, { credentials: "include", headers: { accept: "application/json" } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${url} ${res.status}`);
  return (await res.json()) as T;
}

export const listPublishedPosts = (async (_db: unknown) =>
  (await getJson<{ posts: unknown[] }>("/api/public/blog"))?.posts ?? []) as unknown as Svc["listPublishedPosts"];
export const getPublishedPost = (async (_db: unknown, slug: string) =>
  (await getJson<{ post: unknown }>(`/api/public/blog/${encodeURIComponent(slug)}`))?.post ?? null) as unknown as Svc["getPublishedPost"];
