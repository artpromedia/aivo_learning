# Proposal D15: Stored learner picture instead of list-position assignment (AU-10)

**Status:** Proposed (Gate B — not built; requires owner approval)
**Author:** Devin
**Refs:** AU-10, SHARED-BRIEF rules 9 & 11

## Problem
`apps/web/src/components/auth/LearnerProfileForm.tsx:329` assigns each learner's sign-in picture by list index (`PICTURE_CHOICES[i % PICTURE_CHOICES.length]`). Because the list is built from device cookies and filtered server-side (`device-learner-profiles.ts:81-82`), adding, removing, or filtering a learner changes other learners' pictures. For pre-readers, the picture IS their name.

## Smallest option (recommended — no schema migration if using existing `avatar_url` / `visual_identity`)
- **Option A (zero migration):** Store a deterministic picture token (e.g. `picture:star`, `picture:owl`) in the existing `learners.avatar_url` or `learner_settings` column when the learner is created or edited, and return `pictureKey` from `GET /api/auth/learner-profiles`. For existing learners with no stored `pictureKey`, derive a stable fallback from a hash of `learner.id` (never list position `i`).
- **Option B (additive migration):** Add `picture_key varchar(32)` to `learners` and backfill deterministically from `learner.id`.

## What the screen shows without this
Learner pictures shift whenever another learner is added to or removed from a shared device, confusing pre-readers.
