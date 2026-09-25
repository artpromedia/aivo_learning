# Patch — mounting `RoleScopedPlacementSummary` (Session E, BLOCKED until P05 serves `care-team-view`)

Do **not** mount while the endpoint 404s for every learner: the pages keep their current `TeamBrainSection` degraded copy. Never substitute client-filtered parent data.

## Shared client hook — `apps/web/src/lib/brain-clone/useCareTeamPlacementSummary.ts`
```tsx
"use client";
import { useEffect, useState } from "react";
import { CareTeamAccessError, fetchCareTeamPlacementSummary, type CareRole, type RoleScopedPlacementSummaryDTO } from "./team.v2";

export type CareSummaryState =
  | { status: "loading" }
  | { status: "ready"; summary: RoleScopedPlacementSummaryDTO }
  | { status: "none" }            // 404 — no profile / endpoint not live yet → render nothing new
  | { status: "forbidden" }       // 403 — grant narrowed/revoked → AccessChanged card
  | { status: "error"; retry: () => void };

export function useCareTeamPlacementSummary(learnerId: string, role: CareRole): CareSummaryState {
  const [state, setState] = useState<CareSummaryState>({ status: "loading" });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const ctrl = new AbortController();
    setState({ status: "loading" });
    fetchCareTeamPlacementSummary(learnerId, role, { signal: ctrl.signal })
      .then((s) => setState(s ? { status: "ready", summary: s } : { status: "none" }))
      .catch((e) => setState(e instanceof CareTeamAccessError ? { status: "forbidden" } : { status: "error", retry: () => setTick((n) => n + 1) }));
    return () => ctrl.abort();
  }, [learnerId, role, tick]);
  return state;
}
```

## `apps/web/src/app/teacher/students/[learnerId]/adaptive/page.tsx`
Above `<TeamBrainSection …>`:
```tsx
const placement = useCareTeamPlacementSummary(learnerId, "teacher");
{placement.status === "ready" ? <RoleScopedPlacementSummary summary={placement.summary} inputHref={`/teacher/students/${learnerId}/adaptive/input`} /> : null}
{placement.status === "forbidden" ? <AccessChangedCard /> : null}
{placement.status === "error" ? <RetryCard onRetry={placement.retry} /> : null}
```

## `apps/web/src/app/therapist/clients/[learnerId]/adaptive/page.tsx`
Same, with `role="therapist"` and `inputHref={`/therapist/clients/${learnerId}/adaptive/input`}`.

## `apps/web/src/components/care-adaptive/CareAdaptiveOverviewCard.tsx` (caregiver)
Same, with `role="caregiver"`. The caregiver DTO branch has no level fields by type — do not add any.

## Tests (`RoleScopedPlacementSummary.test.tsx` provided)
- `omitted` → one `[data-omitted]` row per group.
- Caregiver fixture containing a stray `classTarget` still renders no grade text.
- Teacher never receives `guardian_notes` content (locked row only).
