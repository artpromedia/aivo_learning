# 03 · Platform-exception matrix (authoritative)

PE-01 webOnly — district/school/SPED/platform admin workspaces. Handoff: "Open securely on web" card; short-lived signed token → authenticated web session; copy names the reason. SPED approvals inbox goes native in phase 2 (interrupt-driven persona).
PE-02 webOnly — Stripe checkout/portal. Mobile: StoreKit / Play Billing / approved external-payment link per store policy. Billing STATE (plan, seats, subjects) has full parity on the native Billing screen.
PE-03 tablet/web-preferred — curriculum side-by-side source-highlight review. Phone: structured unit editor + source-document viewer; no write capability lost.
PE-04 mobileOnly — offline outbox, push intents, PIN device handoff. Web equivalents are session-based; documented, not gaps.
PE-05 webOnly — bulk CSV import (rosters, item banks). Single-record create has parity; mobile links out.
PE-06 tablet-preferred — grade grid. Phone card entry is full-capability; grid is the adaptation, not the requirement.
PE-07 playback implementation — web Listen uses sequential word chunks when the Stage speech callback cannot expose a completion/rate option; native uses the existing speech helper's playback-rate option. This is an implementation difference only: both provide learner-invoked slower playback, preserve the transcript alternative, and grade the same response.

Enforcement: each row is a nav-registry entry with platform + exception fields; the runtime parity test fails on any web route lacking either a mobile intent or a declared exception.

## PE-P3 — mathematical diagram presentation adaptation

Component-level adaptation, not a new web-only navigation route. P3 web has SVG
function/measurement/number-line/distribution diagrams plus a text description
and data table. MathWorkbenchNative currently uses complete mathematical text,
named parameters, target points and the same table rather than SVG diagrams.
All numeric/proof/trial/notation controls and raw responses exist on both
platforms; native controls additionally use ScanTarget. No scored operation
requires dragging or seeing the SVG. This avoids a new native rendering
dependency but does not claim equivalent visual graph-reading experience.

Owner review: a visual native graph/geometry implementation is still desirable
before broad visual-mathematics rollout. Screen-reader and physical AT device
certification remains separate. The baseline is tested as a text adaptation,
not presented as complete P3 curriculum or native visual parity.
