"use client";

import type { ReactNode } from "react";
import type { Result } from "@/lib/platform-api/types";

export function Loading({ label = "Loading…" }: { label?: string }) {
  return <div className="py-12 text-center text-sm text-slate-400">{label}</div>;
}

export function ErrorState({ error }: { error: string }) {
  return (
    <div className="rounded-xl border border-internal-soft bg-internal-soft/40 p-5 text-sm text-internal">
      Could not load data ({error}). Check service connectivity and your permissions.
    </div>
  );
}

export function EmptyState({ title = "Nothing here yet" }: { title?: string }) {
  return <div className="rounded-xl border border-dashed border-plane-100 p-10 text-center text-sm text-slate-400">{title}</div>;
}

/** Render a Result<T> uniformly. */
export function DataState<T>({
  result,
  children,
}: {
  result: Result<T> | null;
  children: (data: T) => ReactNode;
}) {
  if (!result) return <Loading />;
  if (result.status === "error") return <ErrorState error={result.error} />;
  if (result.status === "empty") return <EmptyState />;
  return <>{children(result.data)}</>;
}
