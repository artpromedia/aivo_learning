"use client";

import * as React from "react";
import { displayName } from "@aivo/identity-display";
import { getLearner } from "./index";

/**
 * Resolve real learner display names client-side for screens whose read
 * model carries only `learnerId` (no server-side name resolution — e.g. the
 * provider workspace's `getIepProviderServices`, which is scoped by
 * `providerId`, not by a staff/guardian caseload the way
 * `resolveLearnerNames` in `services/iep-svc` is). Mirrors the pattern
 * `CaregiverScope`/`TherapistScope` already use: one `getLearner` read per
 * distinct id, resolved once and cached for the ids given.
 *
 * A read the caller isn't authorized for (or a learner id with no matching
 * record) simply stays unresolved — `nameFor` returns `null` and callers
 * render the localized "name unavailable" fallback. NEVER falls back to the
 * raw id: an id is not a name (see scripts/ci/check-design-system.mjs).
 */
export function useLearnerNames(learnerIds: string[]): (learnerId: string) => string | null {
  const [names, setNames] = React.useState<Record<string, string>>({});
  const key = [...new Set(learnerIds)].sort().join(",");

  React.useEffect(() => {
    let cancelled = false;
    const pending = key ? key.split(",").filter((id) => !(id in names)) : [];
    if (pending.length === 0) return;
    void Promise.all(
      pending.map(async (id) => {
        const res = await getLearner(id).catch(() => null);
        const learner = res && res.status === "success" ? res.data : undefined;
        const name = displayName(learner ? [learner.firstName, learner.lastName].filter(Boolean).join(" ") : undefined);
        return [id, name] as const;
      }),
    ).then((resolved) => {
      if (cancelled) return;
      const next: Record<string, string> = {};
      for (const [id, name] of resolved) if (name) next[id] = name;
      if (Object.keys(next).length > 0) setNames((prev) => ({ ...prev, ...next }));
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return React.useCallback((learnerId: string) => names[learnerId] ?? null, [names]);
}
