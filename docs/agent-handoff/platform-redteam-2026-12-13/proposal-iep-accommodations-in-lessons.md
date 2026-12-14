# Proposal: How IEP Accommodations Take Effect in Lessons (Gate B — DV2-2 / SE-05)

**Status:** Proposal only — awaiting owner decision (Rules 9 and 11). No code is built before approval.

## 1. Learners with a Discovery Profile (`discovery_brain_gate`, migration `0433`)

For any learner registered in `discovery_brain_registry`, `selectGoverningRevision` returns **only** the revision released by `discovery_brain_gate`. Inserting a row into `learner_adaptive_profiles` beside it governs nothing.

| Option | How accommodations take effect | Migration? | Who approves? | Time until lessons change |
|---|---|---|---|---|
| **A. Stage through `revise_discovery_brain` (existing path)** | `assessment-svc` stages a candidate revision carrying the IEP's required accommodations and notifies the parent / assigned teacher to approve it in the existing review queue. | **No** (uses existing SQL function). | Parent or assigned teacher (same gate as any Discovery profile revision). | Until that adult approves; lessons run without the new IEP accommodation in the meantime (must be surfaced as "pending profile approval"). |
| **B. Auto-release IEP-authority accommodations only** | Add a dedicated SQL function that appends a new released Discovery revision changing **only** IEP-sourced required accommodations while keeping placements, guardian review status, consent gate, and measurement lineage untouched. | **Yes** (new migration updating `discovery_brain_gate` / adding an IEP-accommodations release function). | Already approved by the IEP team signatures that activated the plan version; no second approval step. | Immediate (seconds after IEP version activation). |
| **C. Read active IEP accommodations beside the Discovery revision** | Keep Discovery brain release untouched; lesson prepare reads `lookupGoverningProfile` **plus** an IEP-authority required-accommodation floor (or merges at read time under the same consent/guardian-hold checks). | **No** (read-side merge or small projection). | IEP team activation alone. | Immediate, without mutating Discovery versions; requires keeping one single read helper in `@aivo/db` so every lesson surface sees the same floor. |

**Recommendation:** **Option B** if the owner wants a single governed revision row to remain the sole source of truth for lessons (with the IEP activation signatures serving as authority, requiring one small migration), or **Option A** if the owner wants no migration and accepts an explicit adult-approval wait with a visible pending badge on the IEP screen.

## 2. Learners with No Profile on File (`none_on_file`)

An IEP activation must **never** fabricate an approved adaptive profile or invent a grade (such as `K`) for a learner who has not completed a baseline/Discovery assessment — doing so silently turns `none_on_file` into `approved` and can admit a learner to lessons without placement data.

- **Proposed rule:** When `assessment-svc` receives `iep.plan.accommodations_changed` for a learner with `none_on_file`, it writes **no** `learner_adaptive_profiles` row and `lookupGoverningProfile` continues to return `none_on_file`. Instead, when the learner's **first** profile revision is later created (baseline finalization or Discovery staging), that writer loads the learner's currently active IEP accommodations (or pending IEP accommodation state) and seeds them as `source: "iep", required: true` from revision 1.
- **Guardian hold invariant:** If a learner's governing revision has `guardian_review_status = 'changes_requested'`, applying an IEP accommodation change **must preserve** `changes_requested` (never resetting it to `pending`) so a guardian's hold is never lifted silently. Every non-accommodation column (assessment method, calibration version, migration `0296` measurement lineage, presentation approval, synthesis snapshot) must be copied verbatim.

## 3. Accommodations Whose Name the Platform Cannot Read

Today `sped_accommodations.name` is free text up to 200 characters, while lesson delivery enforces the closed `SUPPORT_TOKENS` vocabulary (`@aivo/aivo-intelligence-contracts` + `supportKeyForToken` in `@aivo/pedagogy`). Free-text items like `"Extended time (1.5x) on tests and quizzes"` or `"Preferential seating near front"` map to no token; the event carries only `unmappedCount` (never free text).

| Option | What staff see | What it needs |
|---|---|---|
| **1. Show an honest "Not automatically enforced in lessons" notice (minimum)** | On the active IEP accommodations list, every item whose name does not resolve via `supportKeyForToken` shows a clear status badge ("Classroom / manual — not enforced automatically in AIVO lessons") and the activation summary reports the count of unmapped items. | No migration; uses the one shared mapper (`supportKeyForToken`). |
| **2. Optional structured `supportToken` picker on accommodation authoring (recommended with Option 1)** | When authoring an accommodation, staff may keep any legal free-text wording **and** optionally select one or more closed `SUPPORT_TOKENS` (e.g., `extended_time`, `read_aloud`, `breaks`, `large_text`, `scribe`) that AIVO lessons should enforce. Unlinked items show the Option 1 classroom/manual badge. | Small schema addition (`support_tokens jsonb` on `sped_accommodations` — requires migration approval) + authoring UI picker (Codex). |

## Decisions Needed from Owner

1. **Discovery learners:** Approve **Option A** (stage for adult approval, no migration), **Option B** (auto-release IEP accommodations via one new migration), or **Option C** (read-time floor).
2. **Unmapped accommodation names:** Approve **Option 1** (honest manual/classroom badge only, no migration) or **Option 1 + Option 2** (optional structured `SUPPORT_TOKENS` picker on accommodations, one small migration).
3. **Vocabulary package:** Confirm `iep-svc` and `assessment-svc` may share `@aivo/pedagogy`'s `supportKeyForToken` (or move the closed mapper to `@aivo/aivo-intelligence-contracts`, which both services already depend on) so there is strictly one vocabulary with zero hand-written tables.
