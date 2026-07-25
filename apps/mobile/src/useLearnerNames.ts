import * as React from "react";
import { displayName } from "@aivo/identity-display";
import { getLearner } from "@/lib/api";

/**
 * Resolve learner display names for the access surfaces.
 *
 * These screens list grants and invitations, which carry learner IDs and
 * nothing else. Rendering `learnerId.slice(0, 8)…` made a caregiver pick
 * between "a1b2c3d4…" and "e5f6g7h8…" — meaningless for the person holding
 * the phone, and an internal key on their screen. This reads the real profile
 * per learner; when the read is refused or still in flight the hook returns
 * null and the caller renders a localized "name unavailable" instead.
 */
export function useLearnerNames(learnerIds: readonly string[]): (id: string) => string | null {
  const [names, setNames] = React.useState<Record<string, string>>({});
  const key = learnerIds.join(",");

  React.useEffect(() => {
    let cancelled = false;
    const pending = learnerIds.filter((id) => id && !(id in names));
    if (pending.length === 0) return;
    void Promise.all(
      pending.map(async (id) => {
        const res = await getLearner(id).catch(() => null);
        const learner = res && res.status === "success" ? res.data : undefined;
        const name = displayName(
          learner ? [learner.firstName, learner.lastName].filter(Boolean).join(" ") : undefined,
        );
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

  return React.useCallback((id: string) => names[id] ?? null, [names]);
}
