"use client";

import type { ReactNode } from "react";
import type { Result } from "@/lib/platform-api/types";

export function Loading({ label = "Loading\u2026" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 rounded-2xl border border-plane-200 bg-white py-16 text-sm text-slate-500 shadow-sm">
      <span
        className="h-3 w-3 animate-pulse rounded-full bg-aivo-primary"
        aria-hidden
      />
      {label}
    </div>
  );
}

export function ErrorState({ error }: { error: string }) {
  return (
    <div className="rounded-2xl border border-red-200 bg-red-50/70 p-6 text-sm text-red-700 shadow-sm">
      <div className="font-semibold">Could not load data</div>
      <p className="mt-1 text-red-700/90">
        {error}. Check service connectivity and your permissions, then retry.
      </p>
    </div>
  );
}

export function EmptyState({ title = "Nothing here yet" }: { title?: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-plane-200 bg-white/60 p-12 text-center text-sm text-slate-500">
      {title}
    </div>
  );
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
