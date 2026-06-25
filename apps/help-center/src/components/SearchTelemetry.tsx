"use client";

import * as React from "react";
import { track } from "@/lib/analytics";

/** Client telemetry for the search results page: fires a search event and, when
 *  there were no results, logs the (non-sensitive) query for the no-result report. */
export function SearchTelemetry({ query, resultCount, locale }: { query: string; resultCount: number; locale: string }) {
  React.useEffect(() => {
    if (!query) return;
    track({ type: "search", resultCount, hasQuery: true });
    if (resultCount === 0) {
      track({ type: "search_no_result" });
      // Logged server-side without user identity (see /api/search/failure).
      void fetch("/api/search/failure", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ query, locale }),
        keepalive: true,
      }).catch(() => {});
    }
  }, [query, resultCount, locale]);
  return null;
}
