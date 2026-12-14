"use client";
import { useEffect, useRef, useState } from "react";
import { platformSearchBodySchema, platformSearchResultFor } from "@aivo/admin-contracts";
import type { SerializableNavGroup } from "@/components/nav/platform-admin-nav";

export type RecordKind = "tenant" | "case";
type RecordPage = {
  status: "pending" | "ready" | "empty" | "failure" | "limited";
  hits: { kind: "record"; kindWord: string; href: string; label: string }[];
  cursor: string | null;
};
const consoles = { tenant: "/platform/tenants", case: "/platform/support" };
const blank = { hits: [], cursor: null };

// Only server-confirmed destinations already in this session's navigation
// may be requested. Never discover capabilities by probing the endpoint.
export function useRecordSearch(
  q: string,
  confirmed: readonly RecordKind[] | undefined,
  groups: SerializableNavGroup[],
) {
  const destinations = groups.flatMap((g) => g.items);
  const kinds = (["tenant", "case"] as const).filter(
    (kind) => confirmed?.includes(kind) && destinations.some((item) => item.href === consoles[kind]),
  );
  const scope = kinds.join(",");
  const request = useRef<AbortController | null>(null);
  const [saved, setPage] = useState<(RecordPage & { q: string; scope: string }) | null>(null);
  const page = saved?.q === q && saved.scope === scope ? saved : null;
  useEffect(() => {
    setPage(null);
    return () => {
      request.current?.abort();
      request.current = null;
    };
  }, [q, scope]);
  const body = kinds.length ? platformSearchBodySchema.safeParse({ q, kinds }) : null;

  async function submit() {
    if (!body?.success || page?.status === "pending") return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setPage({ ...blank, q, scope, status: "pending" });
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const query = { ...body.data, cursor: page?.cursor ?? undefined };
      const response = await fetch("/api/bff/admin/api/staff/v1/search", {
        method: "POST",
        cache: "no-store",
        credentials: "same-origin",
        redirect: "error",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify(query),
        signal: controller.signal,
      });
      if (!response.ok) throw new Error("search_failed");
      const result = platformSearchResultFor(query, kinds).parse(await response.json());
      const limited =
        !result.groups.length || result.groups.some((g) => !["ok", "empty"].includes(g.result.state));
      const hits = result.groups.flatMap(({ kind, result }) => {
        if ((kind !== "tenant" && kind !== "case") || result.state !== "ok") return [];
        const destination = destinations.find((item) => item.href === consoles[kind]);
        if (!destination) return [];
        // Use only the owner reference and the translated console label.
        return (result.data ?? []).map((row) => ({
          kind: "record" as const,
          href: row.href,
          label: row.ref,
          kindWord: destination.label,
        }));
      });
      if (!controller.signal.aborted)
        setPage({
          q,
          scope,
          hits,
          cursor: limited ? null : result.nextCursor,
          status: limited ? "limited" : hits.length ? "ready" : "empty",
        });
    } catch {
      if (request.current === controller) setPage({ ...blank, q, scope, status: "failure" });
    } finally {
      clearTimeout(timer);
    }
  }
  return {
    enabled: kinds.length > 0,
    canSubmit: !!body?.success && page?.status !== "pending",
    submit,
    page,
  };
}
