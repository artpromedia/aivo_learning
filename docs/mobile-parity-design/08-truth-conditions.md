# 08 · Backend truth-condition mapping (CTA/status → persisted proof)

| Claim | Truth |
|---|---|
| Opened (deep link) | target record fetch 200 rendered |
| Submitted (homework/quiz/assessment) | server 200 on explicit submit |
| Turned in / Completed | canonical ack row (outbox cleared) |
| Saved (edit forms, scores, questions) | server 200 per entity; bulk = per-row echo |
| Published / Unpublished | server flag + (publish) share link minted |
| Shared | share sheet invoked AFTER link/file mint returns |
| Downloaded | OS file-write completion |
| Graded | teacher score row persisted |
| Synced | outbox row acknowledged |
| Plan active | StoreKit/Play receipt validated or Stripe webhook row |
| Grade preview | client recompute, ALWAYS labeled "preview" |
| Excused / Not counted | server flag on the score row |
| Generating (report) | job row in flight |
| Access states (1b) | server 401/403/404/410 codes, never inferred |
CI: status strings render from state enums only (same lint pattern as the readiness package).
