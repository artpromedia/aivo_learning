# 04 · Acceptance criteria

## Global — every screen (WCAG 2.2 AA)
- Keyboard-complete; logical focus order; visible 2px focus ring (offset 2, primary).
- Live regions: status changes `role="status"` (polite, once); errors `role="alert"` with recovery action focus-first.
- Status = icon + word, never color alone (verified grayscale + deuteranopia).
- Touch targets ≥44px web / ≥48px native & primary CTAs; learner surfaces 56–96px.
- Text contrast ≥4.5:1 (chip inks chosen per token map: teacher #0F766E, caregiver-on-wash #92400E, locked #6F6759).
- Layout holds at 200% zoom / iOS AX2: rails wrap under main, chips wrap, no truncation (long-name test: "Dr. Aleksandra Okonkwo-Bamidele").
- `prefers-reduced-motion`: shimmer stops, lifts/fills become fades.
- Loading / empty / error / retry / resume / unavailable are visually + semantically distinct; service failure never renders as an empty state.
- No countdowns; effort = task size. No deficit framing anywhere; red reserved for true failures.
- Learner never sees: adult answers, provenance/source labels, pass-fail or grade-level judgments, IEP contents.

## Station 1 — Setup home + Add learner
- Stepper, progress bar, and groups all read the readiness endpoint; no client-side progress math.
- Required vs optional unmistakable: solid ink chip vs dashed outline + group definitions ("Required means the baseline will wait…", "Just you is enough").
- Devon (other guardian) appears as ⬤ guardian, structurally never grouped with caregivers.
- Baseline gate is an explained card naming each blocker with one primary action; no bare disabled Continue.
- IEP question at add-learner is answer-only (yes/no/not-sure); upload deferred to records station; "not sure" gets the explainer, gates nothing.
- Resume returns to the exact question; saved toast promises it.

## Station 2 — Assessment + care team
- "I haven't observed this" renders as a first-class dashed option with inline meaning; selecting skips recency; review shows honest not-observed counts.
- Reassurance line (supports vs placement) verbatim at intro rail, attestation, and contributor intros.
- Autosave after every answer; sync failure banner never blocks; submit produces receipt id + timestamp.
- All 15 invite states render distinct chips with recovery actions; duplicate + seat-limit block silently-lost invites (draft persisted).
- Invited landing shows role, inviter, learner first name only, see/never-see lists before accept; expired/revoked links reveal nothing about the learner; wrong-account offers switch + re-address.
- Contributor completion visibility: inviter sees finished, never individual answers; no percentage of an in-progress contributor.

## Station 3 — Records import & review
- Legal disclaimer ("does not change or replace the legal document") at entry, finalize, and badge.
- Five doors incl. "Upload later" and "I don't have the document" — both first-class, no dead end.
- 12 pipeline states distinct; scanner-down ≠ unreadable ≠ unsafe; interrupted uploads resume from the same byte offset messaging ("nothing lost").
- Every claim: category, confidence in words, source location (bidirectional highlight), accept/edit/reject, "Why AIVO found this."
- Edits marked "edited by {reviewer}" in provenance; decisions undoable until finalize; unresolved count always visible; Finalize's disabled state carries its reason in text.
- Bulk accept only for high-confidence accommodations, itemized, individually undoable.
- Finalize receipt: counts, reviewer + timestamp, retention choice, "Imported support record" badge.
- Claim text masked in recordings/telemetry; notification copy never quotes the document.

## Stations 4–7 (to ship with same rigor)
- G: one readiness list with Required / Optional-pending / Complete / Waived / Needs-decision groups; every blocker names one action.
- H: learner confirmation, not-a-test framing, read-aloud + response-mode + break + calm-theme choices; parent-only info excluded from learner view; Quicksand type.
- I: one task at a time, progress by subjects explored, break/resume, network recovery, no grade-level judgment; adult-only source labels.
- J: two layers (friendly summary + How AIVO will teach); exact revision + effective date; band never shown as exact grade; approve/add-context/rebaseline/support-change actions; guardian approval separate from professional/legal badges; no free-text placement mutation.
- K: Brain never "ready" with unresolved revision/consent/teach gate; stale + unavailable + rebuild-reason states.
- L: explainability banner (goal vs reading demand) with expandable details incl. actual readability + profile revision; missing-content state keeps the goal visible.
- M: recommendation cards with why-now, evidence window, current→proposed, confidence in words (+numbers where appropriate), approval routing per role, decision receipts; unavailable ≠ empty; stale/superseded/suppressed-until distinct.

## Definition of done (per screen)
Token-exact colors/type/radius (01-TOKEN-MAP) · states complete per matrix · a11y checklist above · analytics events wired with listed props · copy matches artboards (sentence case, no deficit language).
