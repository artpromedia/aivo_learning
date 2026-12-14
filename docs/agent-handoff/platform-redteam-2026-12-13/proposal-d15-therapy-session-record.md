# Proposal D15: One therapy session record (ED-4)

**Status:** Proposed (Gate B — not built; requires owner approval)
**Author:** Devin
**Refs:** ED-4, BRIEF §8 item 12, SHARED-BRIEF rules 9 & 11

## Problem
Therapists currently face two separate session systems:
1. `family-svc` `therapy_sessions` (`/api/family/therapist/sessions`, `/api/family/therapist/notes-due-count`) — powers `/therapist/sessions` and mobile `TherapistSessions`.
2. `iep-svc` service-delivery logs (`/providers/me/services`) — powers IEP service-minute compliance tracking.

Logging a session in one does not appear in the other, causing double entry or missed IEP service minutes.

## Smallest option (recommended)
- **Single write owner (`family-svc` or `iep-svc`, per owner's choice on item 12):** Keep `therapy_sessions` as the single clinician session log and add an optional nullable `iep_service_id` (`uuid`) foreign-reference column (1 additive migration) + emit a domain event so `iep-svc` service-minute compliance reads the linked sessions automatically (or vice versa: make `iep-svc` service-delivery the canonical log for IEP-linked learners and project it into `/api/family/therapist/sessions`).
- **UI consequence:** `/therapist/sessions` and `/providers/me/services` read from one unified list with an optional "Counts toward IEP service minutes" link.

## What the screen shows without this
Therapists see two separate session lists (`/therapist/sessions` and `/providers/me/services`) with an explicit note stating which one counts toward IEP service minutes.
