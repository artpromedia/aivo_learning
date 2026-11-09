# Red-team prompt coverage review

## Verdict

**NO_GO for the complete program.** The prior change did not fully integrate
the uploaded prompt. It delivered useful catalogue metadata, but it did not
deliver the frozen-contract capability package, product surfaces, durable
outboxes, adult/admin journeys, localization certification, or integrated
web/mobile/device evidence. Claiming otherwise would violate the charter's
truthful-success invariant.

## Corrections in this revision

1. Expanded every domain entry with K–12 grade coverage, interface-locale
   disclosure, curriculum/content references, lesson/activity schema refs,
   immutable-scoring presentation rules, required-accommodation enforcement,
   scaffold presentation, evaluator/retrieval/fallback refs, readiness,
   feature-disable, lifecycle, and rollback metadata.
2. Kept deployment bindings explicitly `null` and readiness at
   `CONTENT_REVIEW_REQUIRED`; product metadata cannot self-certify a model or
   instructional locale.
3. Added fail-closed catalogue validation for duplicate coverage, missing AAC
   or switch access, illicit deployment binding, and illicit production-model
   claims.
4. Added the product-owned Homework routing stage. It consumes, but never
   guesses, governed classification and class context; routes every canonical
   subject to the correct tutor capability; records evidence under that
   subject; and blocks answer dumping.
5. Added an instructional-locale gate that keeps interface translation,
   instructional-content certification, model-language certification, script
   direction, TTS, and ASR availability separate.
6. Removed invented curriculum, retrieval, evaluator, feature-control,
   lifecycle, and rollback identifiers. Those bindings now remain explicitly
   empty/null until authoritative contracts provide them.

## Coverage matrix

| Workstream                  | State         | Evidence / remaining gap                                                                                                                                                                                                                                                                         |
| --------------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| B0 audit/setup              | Partial       | Audit and handoff exist. No `origin` remote exists, so actual `origin/main` and Claude bootstrap cannot be fetched.                                                                                                                                                                              |
| B1 frozen capability packs  | Blocked       | Product metadata is ready for an adapter. `packages/aivo-intelligence-contracts` is absent; creating `packages/tutor-capability-packs` would violate the contract-freeze handshake.                                                                                                              |
| B2 domain systems           | Partial       | All 16 domains now declare substantive systems and safety/evidence rules; existing scenes and authored packs remain. This revision adds deterministic Homework routing. Full interactive tools per grade band are not proven.                                                                    |
| B3 explainer/outbox         | Not completed | Durable receipt API remains C2C-002. Existing UI was not represented as durably settled without it.                                                                                                                                                                                              |
| B4 multimodal/accessibility | Partial       | Capability constraints cover required response routes and accommodations. Cross-platform interaction evidence is not complete.                                                                                                                                                                   |
| B5 learner journeys         | Not completed | Existing lesson shell/mobile journeys were audited, not exhaustively proven for every tutor/subject/platform.                                                                                                                                                                                    |
| B6 adult/admin journeys     | Not completed | Read models are blocked on C2C-003; no zero-valued or fabricated metrics were added.                                                                                                                                                                                                             |
| B7 localization             | Partial       | A fail-closed locale gate distinguishes interface translation, content/model certification, RTL direction, and TTS/ASR availability. Full localized surfaces and real certification records are not implemented.                                                                                 |
| B8 E2E/device/offline       | Partial       | Content-pack tests/build, mobile TypeScript, 534 node tests, 63 component tests, copy/design audits, and static Maestro-flow audit pass. Actual iOS, Android, AIVO Pad, screen-reader, visual, load, no-egress, and rollback execution still requires integrated services/device infrastructure. |

## Feature-disable and rollback

Feature flag, kill switch, effective, retirement, and rollback bindings remain
`null`. This is intentional: no control supplied by the missing core plane is
represented as active. Until integration, the safe state is
`CONTENT_REVIEW_REQUIRED`, with no model deployment binding and a program-level
`NO_GO`.
