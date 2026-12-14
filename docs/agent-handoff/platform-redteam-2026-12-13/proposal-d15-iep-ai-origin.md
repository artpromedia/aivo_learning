# Proposal D15: Retain AI origin on persisted IEP items (IA-12)

**Status:** Proposed (Gate B — not built; requires owner approval)
**Author:** Devin
**Refs:** IA-12, BRIEF §8 item 24, SHARED-BRIEF rules 9 & 11

## Problem
When an adult accepts an AI-drafted goal, PLAAFP paragraph, or accommodation from `iep_extracted_candidates` or `brain_recommendations`, the persisted IEP item (`iep_version_goals`, `iep_version_accommodations`, `iep_goals`, `iep_plaafp`, `iep_accommodations`) drops its AI provenance. Reviewers and families cannot tell which items were AI-assisted and who approved them.

## Smallest option (recommended)
- **Migration (1 additive migration):** Add nullable provenance columns to canonical `iep_version_goals`, `iep_version_accommodations`, and `iep_version_plaafp` (and legacy `iep_goals` / `iep_plaafp` / `iep_accommodations` if legacy remains live):
  - `origin` (`"human" | "ai_assisted"`, default `"human"`)
  - `origin_candidate_id` (`uuid`, nullable)
  - `accepted_by` (`uuid`, nullable)
  - `accepted_at` (`timestamptz`, nullable)
- **Contract change:** Include `origin`, `acceptedBy`, `acceptedAt` on IEP item read DTOs so the UI can show an honest *"AI-drafted, reviewed by {name} on {date}"* badge.

## Larger option
Create a separate `iep_item_provenance` join table recording full prompt/model/edit-diff history per item.

## What the screen shows without this
Persisted IEP items show no origin badge; only unaccepted candidates in the import/review queue indicate AI origin.
