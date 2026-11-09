"use client";

import { useEffect, useRef } from "react";

/**
 * Route-intent consumption (command-center spec, Phase 1 §3).
 *
 * A command-palette action may deep-link a console with `?new=<intent>`
 * (e.g. /platform/security?new=incident). The DESTINATION owns the flow: it
 * calls this hook with the intent it consumes and opens its real creation
 * dialog. The palette may only ship intents that some console consumes — the
 * contract lives in `CREATE_INTENTS` (components/nav/platform-admin-nav.ts)
 * and is enforced by the route-intent test and the clicks auditor.
 *
 * Reads `window.location.search` on first client render (the same
 * hydration-safe convention AdminDataGrid uses for `?tab=`), then strips the
 * param so refresh/back does not re-open the dialog.
 */
export function useCreateIntent(intent: string, onOpen: () => void): void {
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("new") !== intent) return;
    opened.current = true;
    params.delete("new");
    const qs = params.toString();
    window.history.replaceState(null, "", window.location.pathname + (qs ? `?${qs}` : ""));
    onOpen();
  }, [intent, onOpen]);
}
