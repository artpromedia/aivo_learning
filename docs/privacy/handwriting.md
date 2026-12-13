# Privacy record: children's handwriting

Status as of 2026-12-13. Owner: the lead for the handwritten-math workstream (`docs/agent-handoff/handwritten-math-2026-12-13/`). Update this file whenever the code, a decision or a store changes. Line references cite `integration/handwritten-math-2026-12-13`.

This record covers handwriting and drawing that learners make on a scratch pad, on web, tablet and mobile. It separates what the code does **today** from what the owner has **decided** and what is still **open**, so nobody reads a decision as a fact about production.

## 1. Decisions that govern this data

| Decision | What it says | Date |
| --- | --- | --- |
| LJ-D6 | The learner turns in the ink and states the answer through the step's normal input. That confirmed answer is scored. The strokes are kept as evidence of working for adults and for process signals. A qualified owned model may later propose a reading for the learner to confirm. Children's handwriting is never sent to a hosted model | Approved 2026-12-13 |
| HW-D2 | Turned-in handwriting is kept 12 months after turn-in, then deleted; an erase request deletes it sooner; a school tenant may set a shorter period. Access is relationship-based: the learner, every guardian on the account, adults with a roster or caseload relationship; admin access only for support, with an audit record. Raw points are kept in the object store only, with the database holding a reference and digest | Approved 2026-12-13 |
| HW-D3 | Consent and the privacy notice for handwriting | Open, needs counsel |
| HW-D4 | Evaluation data from children's handwriting | Open, needs counsel |
| Privacy policy section 3 | No learner information, or anything derived from it, is used to train, fine-tune or evaluate any shared model or system, ours included, even de-identified (`apps/web/src/content/legal/privacy.md:26,197`) | In force |

## 2. What is collected

- **Stroke points:** x, y, time since the stroke started, and where the device reports them, pressure, tilt and pointer type (touch, pen, mouse) (`packages/scratch-pad/src/types.ts:130-148`). Strokes also carry tool, colour and width.
- **Renderings:** an SVG preview of each turned-in page, and SVG or JSON exports an adult requests.
- **Recognition results:** a reading (when a reader exists), its confidence, the resolution the learner chose, and the confirmed answer (`scratch_pad_recognition_results`).
- **Review events:** which adult viewed, previewed, exported or commented on the work (`scratch_pad_review_events`, plus the audit trail).

Work on a `scratch` step is saved only on the device (`apps/web/src/components/learner/lesson-shell/ScratchpadOverlay.tsx:26`) and never uploaded. Only `show_work` and `answer_by_ink` steps turn work in (rule H6).

## 3. Where it lives

| Store | What | Written by | Today | Decided |
| --- | --- | --- | --- | --- |
| Device (browser storage, app memory) | Scratch work | The pad | Not uploaded | Unchanged |
| learning-svc Postgres, nine `scratch_pad_*` tables (`packages/db/src/schema/scratch-pad.ts`, migration `0152_scratch_pad.sql`) | Sessions, pages, the autosave ledger, artifacts, recognition results, feedback, exports, review events | learning-svc | **Raw points are stored** in `scratch_pad_pages.strokes_json` and `scratch_pad_strokes.payload_json`, against the schema's own comment (lines 7-9). No row-level security policy | Raw points in the object store only; the rows keep a reference and digest (HW-DV1-2) |
| Object store: in-cluster MinIO, buckets `aivo-staging-scratch-pad` and `aivo-prod-scratch-pad` (`infra/helm/aivo-service/values-{staging,production}-learning-svc.yaml`) | `scratch-pad/<tenant>/<learner>/<session>/vector-v1.json` and `preview.svg` per turn-in, and exports (`services/learning-svc/src/lib/scratch-pad-storage.ts:38-47`) | learning-svc | Versioned; encrypted with SSE-KMS; current objects never expire (`infra/terraform/modules/object-storage/main.tf:228-253`) | Deleted 12 months after turn-in or sooner (HW-DV1-2) |
| math-recognizer-svc (in the cluster) | Receives strokes for a reading; stores nothing | learning-svc | Receives the learner id, the prompt and the expected answer with the full points (`services/learning-svc/src/services/scratch-pad-recognizer.ts:88-100`) | Strokes only, through `/handwriting/read` (HW-DV1-2) |
| Owned reader runtime (Phase 2, not deployed) | Receives strokes only, never a learner id, prompt or answer (`services/math-recognizer-svc/src/services/handwriting-provider.ts:166-185`) | math-recognizer-svc | Off everywhere (`AIVO_HANDWRITING_PROVIDER: "none"`) | Must write no request to disk and log no payload (`docs/runbooks/owned-handwriting-reader.md`) |
| Object store, same buckets: homework ink (`homework-ink/1`) | One object per saved revision, `scratch-pad/<tenant>/<learner>/hw-ink-<inkId>/ink-r<n>.json`; the row in `homework_work_inks` holds only the key, a digest and the shape (`services/tutor-svc/src/lib/homework-ink.ts:1-37`, `packages/db/src/schema/homework-ink.ts`) | tutor-svc | Points in the object store only; superseded revisions are queued for deletion on save (`homework-ink.ts:282`); no recognition step; read only through tutor-svc's authenticated route for the learner's own homework session. No retention sweep: kept until erasure | Deleted 12 months after turn-in or sooner (HW-DV1-2 sub-item 8) |
| Object store, same buckets: kindergarten artifacts | Photos (`k-photo-<id>`) and the drawing previews the scratch pad writes, read by tutor-svc (`services/tutor-svc/src/lib/k-artifact-storage.ts:2-22`) | tutor-svc (photos), the scratch pad (previews) | Photos swept after `K_PHOTO_RETENTION_DAYS` (default 90; `services/tutor-svc/src/lib/k-photo-retention.ts`); previews follow the scratch-pad rows | Unchanged by HW-D2 for photos; previews follow the scratch-pad decision |
| web app fallback (`apps/web/src/server/db/migrations/0037_scratch_pad.sql`) | Inline vector and preview for local development | apps/web | Development only | Unchanged |

No hosted model, vendor, analytics tool or error tracker is meant to receive strokes. Section 6 lists what enforces that and what does not yet.

## 4. Who can read it

**Today** (`services/learning-svc/src/lib/scratch-pad-access.ts:14-22,57-79`): the learner; the parent recorded as `parentId` (not a second guardian); **any** teacher, therapist, caregiver, admin, district admin, school admin or special-education lead in the same tenant, with no roster or caseload check; platform admins and internal services in any tenant. Views, previews, exports and feedback are recorded in `scratch_pad_review_events` and the audit trail. **Downloading an export is not recorded** (`services/learning-svc/src/routes/scratch-pad.ts:1356-1376`).

**Decided (HW-D2):** the learner; every guardian on the account; adults with a roster or caseload relationship to the learner, as `docs/security/learner-relationship-authorization.md` already requires and the web app already checks (`apps/web/src/server/core/scope.ts:34-49`); admins only for support, with an audit record; every adult access recorded, export downloads included. Work: HW-DV1-2 sub-item 2.

## 5. How long it is kept, exported and erased

**Today:**

- No retention sweep and no delete route. `deletedAt` is read but never set (`services/learning-svc/src/services/scratch-pad-store.ts:256,605`).
- learning-svc's own export and erase refuse any learner with scratch-pad rows (`owner_review_required:scratch_pad_sessions`; `packages/db/src/learner-lifecycle-inventory.ts:1186`).
- data-governance's family erasure deletes the nine tables and queues the objects, for family tenants only (`services/data-governance-svc/src/services/family-owner-erasure.ts`, gated on `B2C_FAMILY`); school tenants get `school_retained`.
- Homework ink in tutor-svc is covered by learning-svc's export and erase (`packages/db/src/learner-lifecycle-inventory.ts:540-544`); erasure queues every stored ink object for deletion (`services/learning-svc/src/services/learning-data-lifecycle.ts:389-396`). Nothing deletes it on a schedule.

**Decided (HW-D2):** 12 months after turn-in, or the shorter period a school tenant sets; an erase request deletes rows and objects sooner, for every tenant type the erase path serves; export includes the work. Legal holds are respected as in `services/tutor-svc/src/lib/k-photo-retention.ts`. Work: HW-DV1-2 sub-items 3 and 4.

## 6. What keeps it inside Aivo

| Control | State |
| --- | --- |
| The reader slot accepts only in-cluster model URLs, refuses redirects, and fails boot when half-configured in staging and production | In code (`handwriting-provider.ts:112-146,227`; `services/math-recognizer-svc/src/index.ts:29-35`) |
| ai-svc never sends photos, scans or handwriting to a hosted model | Stated in code (`services/ai-svc/src/ai_svc/services/homework_text.py:14-16`); scratch-pad strokes do not pass through ai-svc |
| Audit and analytics payloads carry counts only | In code and unit-tested (`sanitizeAnalyticsPayload`, `packages/scratch-pad/src/__tests__/autosave-recognition.test.ts:161-172`) |
| Route handlers do not log bodies | True of the scratch-pad routes; **no test** checks that coordinates stay out of logs, and the tests run with `logger: false` |
| Logger redaction and the Sentry scrubber | Redact credentials and email keys only; **no stroke, point or answer key family** (`packages/observability/src/index.ts:17-52`, `sentry-scrub.ts`). Work: HW-DV1-2 sub-item 5 |
| A CI check for the above | In CI (verify-static): `scripts/ci/check-handwriting-privacy.mjs` fails when the reader slot loses a guard or widens its request, a manifest turns the reader on outside the cluster or without a qualification id, a log, error-report or analytics call in a handwriting path is passed strokes or points, or ai-svc, or a tutor-svc file that calls ai-svc, handles strokes or reads the ink store. It is static: it does not see what a logger serialises at run time, so the log test in HW-DV1-2 sub-item 5 is still needed |

## 7. Consent and notice

**Today:** the scratch-pad routes check no consent purpose. The consent ledger has purposes for child data collection, AI personalisation, service improvement, model training, research participation, speech capture and K-photo capture (`services/data-governance-svc/src/services/consent-store.ts:38`); none names handwriting. The public privacy policy never mentions handwriting, drawings or work samples.

**Open (HW-D3):** whether turned-in handwriting is schoolwork under the existing data-collection consent with the notice updated, or needs its own purpose like speech capture. The lead drafts the notice wording for counsel; nothing is published before the owner and counsel approve. Turn-in does not reach production before HW-D3 is decided.

## 8. Risks

| Risk | Mitigation | State |
| --- | --- | --- |
| Handwriting identifies a child | Kept only in the learner's record; relationship-based access; no export of raw points beyond what HW-D2 allows | Access fix pending (HW-DV1-2) |
| An adult with no relationship reads a child's work | HW-D2 access rule; every access recorded | Pending (HW-DV1-2) |
| Work kept indefinitely | 12-month sweep, per-tenant shorter periods, erase coverage | Pending (HW-DV1-2) |
| Strokes leak through logs, error reports or analytics | Count-only analytics (in place); CI check (in place); scrubber key families and a log test (pending, HW-DV1-2 sub-item 5) | Partly in place |
| More data sent to the recognizer than needed | Strokes only through `/handwriting/read` | Pending (HW-DV1-2) |
| A reader proposes the expected answer to a child who wrote something else, and the child confirms it | The reader never receives the expected answer; the evaluation measures false-credit risk on wrong written answers (HW-L1-4); the owner sets the bar at Gate H2 | Designed |
| A model is trained or tested on learners' work | Forbidden by the privacy policy; evaluation uses synthetic, public or separately consented data only (HW-D4) | In force |
| Two raw-point copies (Postgres and the object store) | Object store only (HW-D2) | Pending (HW-DV1-2) |

## 9. Infrastructure findings for the owner

- The scratch-pad bucket shares the `app-shared` MinIO credential with the transcript, evidence, report and curriculum buckets (`infra/terraform/modules/object-storage/main.tf:287-290`). Proposal: a dedicated credential for learner work.
- Terraform names the bucket's encryption key `<env>-scratch-pad-work` (`main.tf:75`), while the operator steps set the static key `aivo-sse-1` (`infra/terraform/README.md:183-213`). Which one the live buckets use needs confirming by whoever operates MinIO.
- MinIO is reached over plain HTTP inside the cluster (`values-production-learning-svc.yaml`). Not a finding against this workstream alone; noted for the infrastructure review.

## 10. Keeping this record true

Every change to the stores, routes, scrubbers, access rule or retention in the handwriting workstream updates the matching row here in the same commit or the next lead commit. The lead checks this file against the code before each handwriting pull request.
