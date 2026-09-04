# State vocabulary (cross-platform)

Rendered live in the prototype: Platform Admin → State Gallery.

## Data states
live · partial · stale · unavailable · unsupported · not-enough-evidence · not-run · degraded
Rules: unknown never renders as 0%/red/blank; degraded always names the fallback the user actually gets; mock is a red internal-only state, impossible in production builds.

## Workflow states
draft · ready · queued · in-progress · paused · awaiting-review · approved · rejected · superseded · completed · failed · cancelled
Rules: no optimistic success unless the server contract supports it; privileged/async mutations show durable operation receipts (prototype pattern: "receipt XX-123").

## Learner-state language
not assessed · emerging · building · independent · independent-with-uncertainty · supported · remembered later · review due · fragile · lapsed(+support restored) · checking a pattern · resolved
Rules: no single green/yellow/red scale across concepts; freshness fades gently and invites review; supports render as tools (never warnings/deficits); learner-facing vocabulary stays non-clinical ("we'll bring it back", "almost there").

## Token mapping
Chips use 50-tint backgrounds + 600/700 text of: emerald (positive/retained), teal (supported/review), violet (building/brand), amber (early/stale/partial), orange (checking/degraded/fragile), red (unavailable/blocked — never for learner performance), slate (unknown/not-run), indigo (governed/certified).
