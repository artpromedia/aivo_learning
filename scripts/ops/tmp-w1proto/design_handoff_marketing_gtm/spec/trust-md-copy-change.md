# Copy change — trust.md §your-controls

**File:** `apps/web/src/content/legal/trust.md` (v3.0)
**Reason:** terminology audit finding #2. "Virtual Brain" is a retired public term; the approved name is the **Aivo Adaptive Learner Profile** (first reference) / **Learner Profile** (subsequent).
**Review path:** legal review required — this is a published assurance document. No factual commitment changes; the substance of every sentence is preserved and only the product name and one noun are replaced.

## Current text

```markdown
<a id="your-controls"></a>
## Your controls

The Virtual Brain is a governed learner profile your family reviews, corrects, exports, and can delete. Every profile entry shows its source, its contributor, and its freshness, and parent corrections are reviewed rather than silently applied. Export and deletion are available from the parent privacy settings, and institutional data rights are governed by district agreements.
```

## Replacement text

```markdown
<a id="your-controls"></a>
## Your controls

The Aivo Adaptive Learner Profile is a governed record your family reviews, corrects, exports, and can delete. Every profile entry shows its source, its contributor, and its freshness, and parent corrections are reviewed rather than silently applied. Export and deletion are available from the parent privacy settings, and institutional data rights are governed by district agreements.
```

## What changed, exactly

| Before | After | Why |
|---|---|---|
| "The Virtual Brain" | "The Aivo Adaptive Learner Profile" | Retired term → approved product name, first reference in this section |
| "a governed learner profile" | "a governed record" | Avoids "profile" twice in one sentence now that the product name contains it |

Every other word, the anchor id, the heading, and all three commitments (review/correct/export/delete, entry provenance, reviewed corrections, district-governed institutional rights) are unchanged.

## Companion changes in the same PR

| File | Change |
|---|---|
| `apps/web/src/app/(marketing)/virtual-brain/page.tsx` | Delete; add a 301 from `/virtual-brain` to `/platform/learner-profile` |
| `apps/web/src/app/(marketing)/layout.tsx` | Footer key `brainClone` → `learnerProfile`, href → `/platform/learner-profile`; `aiTutors` → `aivoTutors` |
| `apps/web/messages/en.json` | `marketing.footer.links.brainClone` → `learnerProfile` with value "Aivo Adaptive Learner Profile"; `nav.aiTutors` → `nav.aivoTutors` value "Aivo Tutors"; casing pass on `AIVO *` strings |
| `packages/billing-entitlements/src/plans.ts` | `displayName` values → "Aivo Free" / "Aivo Pro" / "Aivo Premium" / "Aivo Enterprise" (display-only; ids, amounts, and `PLAN_CATALOG_VERSION` untouched unless economics change) |
| `apps/help-center/**` | Any "Virtual Brain" / "Brain Clone" occurrence in learner-facing help content |

## Acceptance

- [ ] `rg -i "virtual brain|brain clone|cloud coach"` returns no hits outside internal research directories
- [ ] `/virtual-brain` 301s to `/platform/learner-profile`
- [ ] Trust Center renders the new sentence with the anchor `#your-controls` intact
- [ ] Plan-catalog drift tests and the help-center registry drift test stay green
- [ ] Legal sign-off recorded on the trust.md revision (bump to v3.1, update "Last updated")
