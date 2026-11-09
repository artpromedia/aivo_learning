"use client";

import { useSectionSource } from "@/components/ui/SectionState";

export function ReadSourceStatus({ sourceId, failed, partial = false }: { sourceId: string; failed: boolean; partial?: boolean }) {
  useSectionSource(sourceId, { kind: "summary", status: failed ? "failed" : "ready", freshness: failed ? "unavailable" : partial ? "partial" : "live" });
  return null;
}
