# Patch — `apps/web/src/components/parent/learning-profile/FamilyLearningProfileView.tsx`

Session B applies this by hand (the file is the central owner file; do not overwrite it). Keep: loading/error/empty states, `ApprovalKindsExplainer`, the acknowledgement section and its 200/409/403 handling, and every existing test.

## 1 · Imports
```tsx
import { useMemo, useState } from "react";
import { toV2 } from "@/lib/api/family-learning-profile.v2";
import { discoveryCoverageCount, legacyAreaTiles } from "@/lib/family/learning-profile-model.v2";
import { DiscoveryBundleProgress } from "./DiscoveryBundleProgress";
import { ProfileRevisionBanner } from "./ProfileRevisionBanner";
import { SubjectEvidenceDrawer } from "./SubjectEvidenceDrawer";
import { SubjectPlacementOverview } from "./SubjectPlacementOverview";
import type { AcademicAreaKey } from "./SubjectPlacementCard";
```

## 2 · Derive the typed view once the fetch resolves
```tsx
const v2 = useMemo(() => (view ? toV2(view) : null), [view]);
const [evidenceArea, setEvidenceArea] = useState<AcademicAreaKey | null>(null);
```

## 3 · Header card
- Replace the third fact (`assessmentBand` / `normalizedAssessmentBand`) with Discovery coverage:
```tsx
<Fact
  label={t("fourAreas.coverageFact")}
  value={t("fourAreas.coverageValue", { count: discoveryCoverageCount(v2.discovery) })}
  hint={t("fourAreas.coverageHint")}
/>
```
- Add hints to the two remaining facts: `t("fourAreas.enrolledHint", { name })`, `t("fourAreas.targetHint")`.
- Sub-line: keep `effectiveAt`; append `t("fourAreas.assessedAt", { range })` **only** when `v2.assessment` is served (P03). Never label `effectiveAt` as an assessment date.
- Governance chip next to the version chip: `guardianReviewStatus`/`professionalReviewStatus` already exist — render `t("fourAreas.governing")` when this is the governing (approved) revision.

## 4 · Banner
Replace the inline `newerPendingBanner` paragraph with
```tsx
{view.newerPendingRevision ? <ProfileRevisionBanner kind="newerPending" version={view.newerPendingRevision.profileVersion} /> : null}
```
and render `kind="superseded"` after a 409 refetch, `kind="changesRequested"` when `guardianReviewStatus === "changes_requested"`.

## 5 · Replace the "Subject placements" section
```tsx
<DiscoveryBundleProgress discovery={v2.discovery} learnerName={learnerName} fallbackTiles={legacyAreaTiles(v2)} onResume={onResumeDiscovery} />
<SubjectPlacementOverview view={v2} learnerName={learnerName} onOpenEvidence={setEvidenceArea} onResumeAac={onResumeDiscovery} />
<SubjectEvidenceDrawer open={evidenceArea !== null} areaKey={evidenceArea ?? "math"} view={v2} onClose={() => setEvidenceArea(null)} />
```
`onResumeDiscovery` navigates to the existing Discovery Adventure resume route for this learner (no new product surface).

## 6 · Unchanged
`ApprovalKindsExplainer` (only the `approvalKinds.professionalBody` copy changes — see the copy fragment), acknowledgement card (`ackBodyV2` copy, receipt line unchanged), `placementLevelDisplay` and its tests.

## 7 · Tests to extend in `FamilyLearningProfileView.test.tsx`
- Renders exactly four `[data-area]` tiles for a fixture that also contains a `science` placement.
- Header no longer prints the aggregate band.
- Newer pending revision renders `[data-banner="newerPending"]` while the governing version stays in the header chip.
