# Genuine backend dependencies (frontend ships typed unavailable states until these land)

1. **Plan service**: planItems with kind, learner-safe whyThis, altOptions, required flags; start/resume/choose mutations with idempotent operation ids + receipts.
2. **Retention scheduler surface**: retrievalCheck fetch + outcome write (remembered|almost|restored) + nextReviewAt; queued/replay semantics for offline.
3. **Idea/misconception lifecycle**: learner-safe probe payloads (no hypothesis IDs), teacher approve/modify/dismiss with reason codes; delayed re-check events.
4. **Speech pipeline**: mic-check token, uncertainSpans with learner-confirm endpoint, permission-scoped replay URLs, retention TTL enforcement + erase receipts.
5. **Ink/vision pipeline**: recognitionSpans with confirm endpoint; step verification with firstDivergence marker; hint-policy flag from class settings.
6. **Support efficacy estimates**: verdict + CI + recommendation, fade-test staging with auto-restore events; parent/therapist signal endpoints.
7. **Profile revision API**: diff with sources + conflict resolution, approve/request-correction receipts, learner-safe projection.
8. **Digest composer**: weekly digest payload with explicit partial/missing-data sections (never zeros) + email render.
9. **Aggregate ops telemetry**: capability verification receipts, plane health, detector quality w/ severity, locale certification matrix, plan health, incident feed with guarded kill/rollback/HOLD (step-up) — aggregate-only, tenant-scope enforced.
10. **Receipts ledger**: signed operation receipts (id, actor, scope, expiry) readable by family/teacher surfaces.

Nothing else blocks frontend: all screens render honest unavailable/not-enough-evidence states without invented data.
