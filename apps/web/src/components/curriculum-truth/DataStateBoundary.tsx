"use client";

/**
 * <DataStateBoundary /> — the uniform loading / error / empty / content
 * ladder for every syllabus-sync data block (Slice 0, contract §8). Every
 * block renders exactly ONE of: skeleton (reduced-motion-safe) · honest
 * empty (what's missing + who can fix it) · error (retry + the server's
 * own message, never fabricated zeros) · the content. Feature-disabled and
 * stale are the CALLER's states — they render content-with-banner or an
 * absent surface, not this boundary.
 */
import * as React from "react";
import type { Result } from "@/lib/contracts/types";
import { Loading, ErrorState, EmptyState } from "@/components/states";

export interface DataStateBoundaryProps<T> {
  result: Result<T>;
  onRetry?: () => void;
  /** Localized loading label (callers pass their namespace's copy). */
  loadingLabel?: string;
  /** When provided and truthy for the loaded data, renders the empty state. */
  isEmpty?: (data: T) => boolean;
  emptyTitle?: string;
  emptyBody?: string;
  emptyAction?: React.ReactNode;
  children: (data: T) => React.ReactNode;
}

export function DataStateBoundary<T>({
  result,
  onRetry,
  loadingLabel,
  isEmpty,
  emptyTitle,
  emptyBody,
  emptyAction,
  children,
}: DataStateBoundaryProps<T>) {
  if (result.status === "loading") return <Loading label={loadingLabel} />;
  if (result.status === "error" || result.data === undefined) {
    return (
      <ErrorState
        body={result.error?.message}
        refText={result.error?.ref}
        onRetry={onRetry}
      />
    );
  }
  if (isEmpty?.(result.data) && emptyTitle) {
    return <EmptyState title={emptyTitle} body={emptyBody} variant="compact" action={emptyAction} />;
  }
  return <>{children(result.data)}</>;
}
