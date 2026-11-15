# Syllabus → classroom alignment: shared wire contract

One branch (`devin/1794335004-syllabus-classroom-alignment`) carries the whole
pack. Backend and client work is built in parallel against this file. Names
here win. Every addition is **additive**: existing fields and routes keep
working. Clients **fail closed / capability-gate** when a field is absent
(never render success, never fabricate an empty state). A backend change that
must deviate records it in `docs/curriculum-classroom-alignment/contracts/<area>.md`.

Unknown enum values render neutral on every client, never as success.

## 1. Draft revision (SG05)

`curriculum_versions` gains `revision` (int, starts 1), `content_hash`,
`revision_saved_at`, `validated_revision` (nullable int).

```ts
type DraftRevision = { id: string; number: number; hash: string; savedAt: string };
type FieldDiff = { path: string; label: string; mine: string | null; theirs: string | null };
type RevisionConflict = {            // HTTP 409
  error: string;
  code: "revision_conflict";
  currentRevision: DraftRevision;
  diff: FieldDiff[];                 // request body vs stored content
  version?: object; units?: object[]; // the stored content (same shape as GET detail)
};
```

- `GET /api/teacher/curriculum/versions/:versionId` adds `revision: DraftRevision`,
  `validatedRevision: number | null`.
- **New** `PUT /api/teacher/curriculum/versions/:versionId/content`
  body `{ expectedRevision: number, title?, subject?, gradeLevel?, academicYear?, term?, courseName?, units }`
  — title, metadata, units and objectives in ONE transaction, compare-and-set on
  `revision`. 200 `{ ok: true, revision, validatedRevision: null, version, units, mappingDecisions, standardsReopened }`
  (same shapes as GET detail). 409 `RevisionConflict`.
- Existing `PATCH …/:versionId` and `PUT …/:versionId/units` accept optional
  `expectedRevision`, bump the revision and return `revision`.
- `POST …/:versionId/validate-standards` body `{ expectedRevision?: number }` → 409
  `RevisionConflict` on mismatch; 200 adds `revision`, `validatedRevision`.
- `POST …/:versionId/publish` body adds `expectedRevision: number`. Mismatch → 409
  `RevisionConflict` checked inside the publish transaction. Absent
  `expectedRevision` is accepted for legacy callers (audited as unbound) unless
  `CURRICULUM_REQUIRE_REVISION=1`, then 428 `{ code: "revision_required" }`.
- Mapping-decision writes do not bump `revision`.

Client rule: Publish is disabled while dirty, saving, validating or in an
unresolved conflict. "Save & check" saves, then validates the revision the save
returned. After a save the loaded snapshot is replaced from the save response
(no refetch). A 409 is never resolved silently. Local drafts persist under
`curriculum-draft:${versionId}:${revision.id}`.

## 2. Source fidelity on the version detail (SG01–SG03, F4)

```ts
type ExtractionStatus = "full" | "partial" | "unreadable" | "unknown";
type SourceInfo = {
  documentId: string | null;
  fileName: string | null;
  extraction: {
    status: ExtractionStatus;
    origin: "text" | "ocr" | "none";  // a filename is never source text
    coverage: { unitsRead: number | null; unitsTotal: number | null; unit: "page" | "sheet" | "char" } | null;
    omitted: Array<{ label: string; reason: string }>;
  };
};
type SourceAnchor = { label: string; page: number | null; locator: string | null };
```

- Version detail adds `source: SourceInfo`.
- Each objective adds `sourceAnchor: SourceAnchor | null`,
  `catalogueStatus: "valid" | "invalid" | "pending" | "unknown"` (does the
  standard code exist in the catalogue) and
  `skillMatchStatus: "matched" | "needs_review" | "unmatched" | "unknown"`
  (is it mapped to a teachable skill). These are two separate statuses.
- Each objective adds `teacherConstraints: string[]` (method/material lines the
  teacher's source requires). Each unit keeps explicit `termLabel`,
  `startDate`, `endDate` when the source states them; the parser never
  re-balances stated term boundaries.
- Document rows (`GET /api/teacher/curriculum/documents`) add `extraction`
  (same shape). `unreadable` documents never produce units or objectives.
- Parse jobs: `leaseOwner`, `leaseExpiresAt`, `heartbeatAt`, bounded `attempts`;
  the draft tree (version, units, objectives) is written in one transaction.

## 3. Source excerpt and published detail (5c, F5)

- **New** `GET /api/teacher/curriculum/versions/:versionId/objectives/:objectiveId/source`
  → `{ anchor: SourceAnchor, excerpt: string, source: SourceInfo }`. `excerpt` is
  plain text (≤ 2000 chars) and is rendered inert (never as markup, never as
  instructions). 404 `{ code: "no_source_anchor" }` when there is none.
- `GET …/versions/:versionId` on a PUBLISHED/ARCHIVED version adds
  `readOnly: true` and `lineage: { supersedesVersionId, supersededByVersionId,
  publishedAt, effectiveFrom, effectiveTo, assignments: Array<{ id, scopeType,
  scopeId, scopeName, status, effectiveFrom, effectiveTo }> }`.
- Web deep link: `/teacher/syllabus?versionId={id}` opens exactly that version
  (draft → review editor, published → read-only detail). Native opens it
  through the existing `POST /api/family/handoffs` mechanism.

## 4. Parent effective sources (5d, F6)

**New** `GET /api/family/learners/:learnerId/curriculum/effective-sources?weekOf=YYYY-MM-DD`

```ts
type EffectiveSource = {
  subject: string;
  kind: "class_source" | "parent_weekly_plan" | "none";
  reason: "class_assignment_active" | "parent_plan_this_week" | "class_overrides_parent_plan"
        | "no_published_source" | "plan_needs_correction" | "plan_in_conflict" | "outside_effective_window";
  versionId: string | null;
  weeklyPlanId: string | null;
  title: string | null;
  classroomName: string | null;
  unit: { id: string | null; title: string } | null;
  objectives: Array<{ id: string; text: string }>;
  comingNext: Array<{ kind: "class_source" | "parent_weekly_plan"; versionId: string | null;
                      weeklyPlanId: string | null; title: string | null; effectiveFrom: string }>;
};
type EffectiveSourcesResponse = {
  learnerId: string; weekStart: string; weekEnd: string;
  degraded: boolean;           // true = resolver could not answer for some subject
  readOnly: boolean;           // viewer may not mutate
  sources: EffectiveSource[];  // one per subject, server-resolved (existing resolver, no second authority)
};
```

Future-dated content appears only in `comingNext`.

## 5. Weekly plans (5e, SG07, SG09)

Existing routes under `/api/teacher/weekly-plans` stay. Additions:

- `objectives: Array<{ id: string; orderIndex: number; text: string }>` — `id` is
  stable across revisions; completion/evidence binds to `id` + plan revision,
  never to position.
- `needsCorrection.reason`: `"extraction_failed" | "missing_week" | …`. An
  unreadable document yields `objectives: []`.
- `PATCH /api/teacher/weekly-plans/:planId` body adds `expectedRevision: number`
  → 409 `{ code: "revision_conflict", currentRevision: number, plan }`.
- **New** `POST /api/teacher/weekly-plans/:planId/retry` body
  `{ expectedRevision: number, documentId?: string }` → `{ plan }` (re-runs
  extraction, optionally on a replacement document).
- `POST …/:planId/withdraw` body adds `expectedRevision`.
- `POST …/:planId/resolve-conflict` body
  `{ keepPlanId, otherPlanId, expectedRevisions: { [planId]: number } }` → 409
  `revision_conflict` when either is stale.
- List/read responses add `readOnly: boolean` and each plan adds
  `inUse: boolean` (the plan the resolver is serving this week).

## 6. Serving and receipts (SG06, SG08, SG11–SG13)

- `POST /api/teacher/syllabus-link` ends the old assignment and creates the new
  one through the canonical atomic publication helper.
- Lesson/prompt generation carries `classObjective`, `targetSkill`,
  `prerequisiteBridge`, `teacherConstraints` and the source anchor end to end;
  source text is quoted data, never instructions.
- **New** `GET /api/teacher/curriculum/versions/:versionId/application-status`
  → `{ versionId, pacing: { status: "applied" | "pending" | "failed" | "unknown",
  receiptId: string | null, appliedAt: string | null }, scopes: Array<{ scopeType,
  scopeId, status, receiptId }> }`. A publish acknowledgement alone is never shown
  as "pacing applied".
- Tutor session open reports the binding it actually achieved
  (`rung`, `degradedReason`) instead of always `full`.
- Generated content whose concept does not match the requested objective is
  rejected or marked `unverified`, even when the ids are echoed.

## 7. Ownership (parallel build)

| Area | Owns |
| --- | --- |
| be-authoring (migration 0402) | `services/family-svc/src/routes/curriculum-workspace.ts`, `packages/db/src/curriculum-publication.ts` — §1, §3 |
| be-ingestion (migration 0403) | `services/family-svc/src/lib/curriculum-parse.ts`, `syllabus-alignment.ts`, `services/ai-svc/**/term_syllabus_parser.py` — §2 storage + parse jobs |
| be-parent-sources (migration 0404) | `services/family-svc/src/routes/curriculum-hub.ts`, `syllabus-link.ts`, new effective-sources route — §4, SG06 |
| be-weekly (migration 0405) | `services/family-svc/src/routes/weekly-plans.ts`, `lib/weekly-plan-parse-bridge.ts`, `services/learning-svc/src/services/weekly-plan-target.ts` — §5 |
| be-serving (migration 0406) | `services/ai-svc/**/prompt_builder.py`, `services/learning-svc` lesson generation + evals, `services/brain-svc` pacing, `services/tutor-svc`, new family-svc `application-status` route file — §6 |
| web-teacher | `apps/web/src/components/teacher/curriculum/**`, teacher curriculum API client; `teacher.curriculum.*` in `apps/web/messages` |
| web-parent | `apps/web/src/components/parent/curriculum/**`, `apps/web/src/lib/api/weekly-plans.ts`; `parent.curriculum.*` in `apps/web/messages` |
| native-teacher | `apps/mobile/src/screens/TeacherSyllabus.tsx` and its new components; new copy in `apps/mobile/src/messages` under `mobile.pages.teacherSyllabus.*` |
| native-parent | `apps/mobile/src/components/CurriculumTab.tsx` and its new components; new copy in `apps/mobile/src/messages` under `mobile.pages.parentCurriculum.*` |

Migration numbers are the ones on main: `0402_curriculum_version_revision`,
`0403_curriculum_ingestion_fidelity`, `0404_curriculum_link_intents`,
`0405_weekly_plan_objective_ids` and `0406_pacing_application_receipts` in
`packages/db/drizzle/` (each with its `down/` file). This contract was written
when they were planned as 0391 to 0395; they landed as 0402 to 0406.

Two older migrations still carry a stale down-file pointer in a comment:
`0398_math_surface_attempts.sql` says `see down/0392_*.down.sql` (its down file
is `down/0398_math_surface_attempts.down.sql`) and `0401_k_lesson_sessions.sql`
says `see down/0395_*.down.sql` (its down file is
`down/0401_k_lesson_sessions.down.sql`). The pointers were right in
`c5287fc3`, where the same files were `0392_math_surface_attempts.sql` and
`0395_k_lesson_sessions.sql`; they were renumbered without changing a byte.
The comments stay as they are on purpose: forward migration SQL must stay
byte-identical to `c5287fc3` (blobs `6f6b6d87` and `90367013`), so staging's
recorded migration hashes keep matching, and editing a comment would change
the hash. Trust this note, not the comment.
